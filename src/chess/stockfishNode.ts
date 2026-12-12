import { createRequire } from 'module';
import { Chess } from 'chess.js';

const require = createRequire(import.meta.url);
const loadStockfish = require('stockfish') as (
  flavor: string,
  onMessage?: (line: string) => void
) => {
  processCommand: (cmd: string) => void;
  terminate: () => void;
};

export interface NodeStockfishLine {
  multipv: number;
  centipawns: number;
  mateIn: number | null;
  scoreLabel: string;
  bestMoveSan: string;
  bestMoveFrom: string;
  bestMoveTo: string;
  pv: string[];
  depth: number;
}

export interface NodeStockfishEval {
  engine: string;
  centipawns: number;
  mateIn: number | null;
  depth: number;
  summary: string;
  bestMoveSan: string;
  bestMoveFrom: string;
  bestMoveTo: string;
  pv: string[];
  topLines: NodeStockfishLine[];
}

function formatEvalLabel(cp: number, mateIn: number | null): string {
  if (mateIn !== null) {
    const whiteFavored = mateIn === 0 ? cp >= 0 : mateIn > 0;
    return `${whiteFavored ? '+' : '-'}M${Math.abs(mateIn)}`;
  }
  const pawns = cp / 100;
  if (Math.abs(pawns) < 0.05) return '0.00';
  return `${pawns > 0 ? '+' : ''}${pawns.toFixed(2)}`;
}

function formatEvalSummary(cp: number, mateIn: number | null): string {
  const label = formatEvalLabel(cp, mateIn);
  const desc =
    mateIn !== null
      ? mateIn === 0
        ? cp >= 0
          ? 'White wins by checkmate'
          : 'Black wins by checkmate'
        : mateIn > 0
          ? 'White has forced mate'
          : 'Black has forced mate'
      : cp > 120
        ? 'Clear advantage for White'
        : cp > 40
          ? 'Slight edge for White'
          : cp < -120
            ? 'Clear advantage for Black'
            : cp < -40
              ? 'Slight edge for Black'
              : 'Balanced position';
  return `${label} (${desc})`;
}

function convertUciMovesToSan(
  fen: string,
  uciMoves: string[],
  maxMoves = 8
): { pvSan: string[]; firstFrom: string; firstTo: string } {
  const chess = new Chess(fen);
  const pvSan: string[] = [];
  let firstFrom = '';
  let firstTo = '';

  for (const uci of uciMoves.slice(0, maxMoves)) {
    if (!uci || uci.length < 4) break;
    const from = uci.slice(0, 2);
    const to = uci.slice(2, 4);
    const promotion = uci.length > 4 ? uci.slice(4, 5).toLowerCase() : undefined;
    try {
      const m = chess.move({ from, to, promotion });
      if (!m) break;
      if (pvSan.length === 0) {
        firstFrom = m.from;
        firstTo = m.to;
      }
      pvSan.push(m.san);
    } catch {
      break;
    }
  }
  return { pvSan, firstFrom, firstTo };
}

let engineInstance: ReturnType<typeof loadStockfish> | null = null;
let engineReadyPromise: Promise<ReturnType<typeof loadStockfish>> | null = null;
let activeListener: ((line: string) => void) | null = null;
let commandQueue: Promise<unknown> = Promise.resolve();

/**
 * Terminates and resets the shared Node.js Stockfish WASM instance.
 */
export function terminateNodeStockfish(): void {
  if (engineInstance) {
    try {
      engineInstance.terminate();
    } catch {
      // ignore termination failure
    }
  }
  engineInstance = null;
  engineReadyPromise = null;
  activeListener = null;
}

function getNodeStockfish(): Promise<ReturnType<typeof loadStockfish>> {
  if (engineReadyPromise) return engineReadyPromise;

  engineReadyPromise = new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      terminateNodeStockfish();
      reject(new Error('Server Stockfish initialization timed out.'));
    }, 10000);

    // Emscripten inside stockfish-19-lite-single.js sets global.fetch = null in Node.js;
    // preserve Node's native fetch so @google/genai continues to work.
    const originalFetch = globalThis.fetch;

    const engine = loadStockfish('lite-single', (line: string) => {
      const trimmed = line.trim();
      if (trimmed === 'uciok') {
        setTimeout(() => engine.processCommand('isready'), 0);
        return;
      }
      if (trimmed === 'readyok' && !engineInstance) {
        if (originalFetch && typeof globalThis.fetch !== 'function') {
          globalThis.fetch = originalFetch;
        }
        clearTimeout(timer);
        engineInstance = engine;
        setTimeout(() => resolve(engine), 0);
        return;
      }
      if (activeListener) {
        activeListener(trimmed);
      }
    });

    if (originalFetch && typeof globalThis.fetch !== 'function') {
      globalThis.fetch = originalFetch;
    }

    engine.processCommand('uci');
  });

  return engineReadyPromise;
}

/**
 * Evaluates a FEN position on Node.js using Stockfish 19 WASM with serialized queuing.
 */
export function evaluateFenWithStockfishNode(
  fen: string,
  depth = 12,
  multiPv = 3
): Promise<NodeStockfishEval> {
  const chess = new Chess(fen);
  if (chess.isGameOver()) {
    const mateIn = chess.isCheckmate() ? 0 : null;
    const centipawns = chess.isCheckmate() ? (chess.turn() === 'w' ? -100000 : 100000) : 0;
    const summary = chess.isCheckmate()
      ? chess.turn() === 'w'
        ? 'Black wins by checkmate'
        : 'White wins by checkmate'
      : 'Draw';
    return Promise.resolve({
      engine: 'Stockfish 19',
      centipawns,
      mateIn,
      depth: 0,
      summary,
      bestMoveSan: '',
      bestMoveFrom: '',
      bestMoveTo: '',
      pv: [],
      topLines: [],
    });
  }

  const clampedDepth = Math.max(4, Math.min(18, depth));
  const clampedMultiPv = Math.max(1, Math.min(5, multiPv));
  const sideMultiplier = chess.turn() === 'w' ? 1 : -1;

  const task = commandQueue.then(
    () =>
      new Promise<NodeStockfishEval>((resolve, reject) => {
        getNodeStockfish()
          .then((engine) => {
            const linesByPv = new Map<
              number,
              { depth: number; cp: number; mateIn: number | null; pvUci: string[] }
            >();

            const timer = setTimeout(() => {
              activeListener = null;
              terminateNodeStockfish();
              reject(new Error('Stockfish analysis timed out.'));
            }, 12000);

            activeListener = (line: string) => {
              if (line.startsWith('info ')) {
                if (line.includes('upperbound') || line.includes('lowerbound')) return;
                const dMatch = line.match(/\bdepth\s+(\d+)/);
                const sMatch = line.match(/\bscore\s+(cp|mate)\s+(-?\d+)/);
                const pMatch = line.match(/\bpv\s+(.+)$/);
                if (!dMatch || !sMatch || !pMatch) return;

                const d = Number.parseInt(dMatch[1], 10);
                const mpvMatch = line.match(/\bmultipv\s+(\d+)/);
                const mpv = mpvMatch ? Number.parseInt(mpvMatch[1], 10) : 1;
                const rawVal = Number.parseInt(sMatch[2], 10);

                let cp = 0;
                let mateIn: number | null = null;
                if (sMatch[1] === 'mate') {
                  mateIn = rawVal * sideMultiplier;
                  cp = mateIn > 0 ? 100000 - Math.abs(mateIn) : -(100000 - Math.abs(mateIn));
                } else {
                  cp = rawVal * sideMultiplier;
                }

                const pvUci = pMatch[1].trim().split(/\s+/).filter(Boolean);
                if (pvUci.length > 0) {
                  linesByPv.set(mpv, { depth: d, cp, mateIn, pvUci });
                }
              } else if (line.startsWith('bestmove ')) {
                clearTimeout(timer);
                activeListener = null;

                const sorted = Array.from(linesByPv.entries()).sort((a, b) => a[0] - b[0]);
                const topLines: NodeStockfishLine[] = [];
                let firstFrom = '';
                let firstTo = '';

                for (const [mpv, info] of sorted) {
                  const conv = convertUciMovesToSan(fen, info.pvUci, 8);
                  if (conv.pvSan.length === 0) continue;
                  if (topLines.length === 0) {
                    firstFrom = conv.firstFrom;
                    firstTo = conv.firstTo;
                  }
                  topLines.push({
                    multipv: mpv,
                    centipawns: info.cp,
                    mateIn: info.mateIn,
                    scoreLabel: formatEvalLabel(info.cp, info.mateIn),
                    bestMoveSan: conv.pvSan[0],
                    bestMoveFrom: conv.firstFrom,
                    bestMoveTo: conv.firstTo,
                    pv: conv.pvSan,
                    depth: info.depth,
                  });
                }

                const primaryEntry = sorted[0]?.[1];
                const primaryLine = topLines[0];
                const summary = primaryEntry
                  ? formatEvalSummary(primaryEntry.cp, primaryEntry.mateIn)
                  : '0.00 (Balanced position)';

                resolve({
                  engine: 'Stockfish 19',
                  centipawns: primaryEntry?.cp ?? 0,
                  mateIn: primaryEntry?.mateIn ?? null,
                  depth: primaryLine?.depth ?? clampedDepth,
                  summary,
                  bestMoveSan: primaryLine?.bestMoveSan ?? '',
                  bestMoveFrom: firstFrom,
                  bestMoveTo: firstTo,
                  pv: primaryLine?.pv ?? [],
                  topLines,
                });
              }
            };

            engine.processCommand(`setoption name MultiPV value ${clampedMultiPv}`);
            engine.processCommand(`position fen ${fen}`);
            engine.processCommand(`go depth ${clampedDepth}`);
          })
          .catch(reject);
      })
  );

  commandQueue = task.catch(() => undefined);
  return task;
}
