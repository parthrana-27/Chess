import { Chess } from 'chess.js';
import type { StockfishCandidateLine, StockfishEvaluation } from './types';
import { formatEvalScore } from '../lib/utils';

const MATE_SCORE = 100000;
const STOCKFISH_WORKER_URL = '/stockfish/stockfish-19-lite-single.js';
const DEFAULT_DEPTH = 14;
const DEFAULT_MULTIPV = 3;
const SEARCH_TIMEOUT_MS = 20000;

export interface ParsedUciInfo {
  depth: number;
  multipv: number;
  centipawns: number;
  mateIn: number | null;
  pvUci: string[];
}

export interface StockfishAnalyzeOptions {
  depth?: number;
  multiPv?: number;
  signal?: AbortSignal;
  onProgress?: (evaluation: StockfishEvaluation) => void;
}

/**
 * Formats centipawn or mate score into a human-readable summary matching OpeningIQ's evaluator.
 */
export function formatEvaluationSummary(centipawns: number, mateIn: number | null): string {
  const evalLabel = formatEvalScore(centipawns, mateIn);
  const advantageText =
    mateIn !== null
      ? mateIn > 0
        ? 'White has forced mate'
        : 'Black has forced mate'
      : centipawns > 120
        ? 'Clear advantage for White'
        : centipawns > 40
          ? 'Slight edge for White'
          : centipawns < -120
            ? 'Clear advantage for Black'
            : centipawns < -40
              ? 'Slight edge for Black'
              : 'Balanced position';

  return `${evalLabel} (${advantageText})`;
}

/**
 * Converts a UCI move string (e.g. "e2e4", "e7e8q") into from/to squares and SAN in the given position.
 */
export function convertUciMove(
  chess: Chess,
  uciMove: string
): { san: string; from: string; to: string } | null {
  if (!uciMove || uciMove.length < 4) return null;
  const from = uciMove.slice(0, 2);
  const to = uciMove.slice(2, 4);
  const promotion = uciMove.length > 4 ? uciMove.slice(4, 5).toLowerCase() : undefined;

  try {
    const move = chess.move({ from, to, promotion });
    if (!move) return null;
    return { san: move.san, from: move.from, to: move.to };
  } catch {
    return null;
  }
}

/**
 * Converts a sequence of UCI PV moves into SAN notation starting from the given FEN.
 */
export function convertUciPvToSan(
  fen: string,
  pvUci: string[],
  maxMoves = 8
): {
  pvSan: string[];
  firstMoveFrom: string;
  firstMoveTo: string;
} {
  const chess = new Chess(fen);
  const pvSan: string[] = [];
  let firstMoveFrom = '';
  let firstMoveTo = '';

  for (const uci of pvUci.slice(0, maxMoves)) {
    const converted = convertUciMove(chess, uci);
    if (!converted) break;
    if (pvSan.length === 0) {
      firstMoveFrom = converted.from;
      firstMoveTo = converted.to;
    }
    pvSan.push(converted.san);
  }

  return { pvSan, firstMoveFrom, firstMoveTo };
}

/**
 * Parses a UCI "info" output line and normalizes scores to White's perspective.
 */
export function parseStockfishInfoLine(line: string, fen: string): ParsedUciInfo | null {
  if (!line.startsWith('info ')) return null;
  if (line.includes('upperbound') || line.includes('lowerbound')) return null;

  const depthMatch = line.match(/\bdepth\s+(\d+)/);
  const scoreMatch = line.match(/\bscore\s+(cp|mate)\s+(-?\d+)/);
  const pvMatch = line.match(/\bpv\s+(.+)$/);

  if (!depthMatch || !scoreMatch || !pvMatch) return null;

  const depth = Number.parseInt(depthMatch[1], 10);
  const multipvMatch = line.match(/\bmultipv\s+(\d+)/);
  const multipv = multipvMatch ? Number.parseInt(multipvMatch[1], 10) : 1;

  const chess = new Chess(fen);
  const sideMultiplier = chess.turn() === 'w' ? 1 : -1;
  const rawValue = Number.parseInt(scoreMatch[2], 10);

  let centipawns = 0;
  let mateIn: number | null = null;
  if (scoreMatch[1] === 'mate') {
    mateIn = rawValue * sideMultiplier;
    centipawns = mateIn > 0 ? MATE_SCORE - Math.abs(mateIn) : -(MATE_SCORE - Math.abs(mateIn));
  } else {
    centipawns = rawValue * sideMultiplier;
  }

  const pvUci = pvMatch[1].trim().split(/\s+/).filter(Boolean);
  if (pvUci.length === 0) return null;

  return { depth, multipv, centipawns, mateIn, pvUci };
}

/**
 * Builds a complete StockfishEvaluation from parsed MultiPV lines for a given FEN.
 */
export function buildStockfishEvaluation(
  fen: string,
  linesByPv: Map<number, ParsedUciInfo>,
  fallbackDepth: number,
  bestMoveUci?: string
): StockfishEvaluation {
  const chess = new Chess(fen);
  if (chess.isGameOver()) {
    const mateIn = chess.isCheckmate() ? 0 : null;
    const cp = chess.isCheckmate() ? (chess.turn() === 'w' ? -MATE_SCORE : MATE_SCORE) : 0;
    return {
      engine: 'Stockfish 19',
      centipawns: cp,
      mateIn,
      bestMoveSan: '',
      bestMoveFrom: '',
      bestMoveTo: '',
      pv: [],
      depth: 0,
      summary: chess.isCheckmate()
        ? chess.turn() === 'w'
          ? 'Black wins by checkmate'
          : 'White wins by checkmate'
        : 'Draw',
      topLines: [],
    };
  }

  const sortedInfos = Array.from(linesByPv.values()).sort((a, b) => a.multipv - b.multipv);
  const topLines: StockfishCandidateLine[] = [];

  for (const info of sortedInfos) {
    const { pvSan, firstMoveFrom, firstMoveTo } = convertUciPvToSan(fen, info.pvUci, 8);
    if (pvSan.length === 0) continue;
    topLines.push({
      multipv: info.multipv,
      centipawns: info.centipawns,
      mateIn: info.mateIn,
      scoreLabel: formatEvalScore(info.centipawns, info.mateIn),
      bestMoveSan: pvSan[0],
      bestMoveFrom: firstMoveFrom,
      bestMoveTo: firstMoveTo,
      pv: pvSan,
      depth: info.depth,
    });
  }

  const primary = topLines[0];
  let bestMoveSan = primary?.bestMoveSan ?? '';
  let bestMoveFrom = primary?.bestMoveFrom ?? '';
  let bestMoveTo = primary?.bestMoveTo ?? '';

  if (!bestMoveSan && bestMoveUci && bestMoveUci !== '(none)') {
    const converted = convertUciMove(new Chess(fen), bestMoveUci);
    if (converted) {
      bestMoveSan = converted.san;
      bestMoveFrom = converted.from;
      bestMoveTo = converted.to;
    }
  }

  const centipawns = primary?.centipawns ?? 0;
  const mateIn = primary?.mateIn ?? null;
  const depth = primary?.depth ?? fallbackDepth;

  return {
    engine: 'Stockfish 19',
    centipawns,
    mateIn,
    bestMoveSan,
    bestMoveFrom,
    bestMoveTo,
    pv: primary?.pv ?? (bestMoveSan ? [bestMoveSan] : []),
    depth,
    summary: formatEvaluationSummary(centipawns, mateIn),
    topLines,
  };
}

interface PendingSearch {
  fen: string;
  depth: number;
  multiPv: number;
  signal?: AbortSignal;
  onProgress?: (evaluation: StockfishEvaluation) => void;
  resolve: (evaluation: StockfishEvaluation) => void;
  reject: (err: Error) => void;
}

class StockfishWorkerClient {
  private worker: Worker | null = null;
  private readyPromise: Promise<void> | null = null;
  private currentMultiPv = 1;
  private isSearching = false;
  private waitingForReady = false;
  private queued: PendingSearch | null = null;
  private active: {
    search: PendingSearch;
    linesByPv: Map<number, ParsedUciInfo>;
    lastProgressDepth: number;
    timer: ReturnType<typeof setTimeout>;
    aborted: boolean;
  } | null = null;

  private ensureWorker(): Promise<void> {
    if (this.readyPromise) return this.readyPromise;
    if (typeof Worker === 'undefined') {
      return Promise.reject(new Error('Web Workers are not supported in this environment.'));
    }

    this.readyPromise = new Promise<void>((resolve, reject) => {
      try {
        const worker = new Worker(STOCKFISH_WORKER_URL);
        this.worker = worker;

        const initTimer = setTimeout(() => {
          this.terminate();
          reject(new Error('Stockfish engine initialization timed out.'));
        }, 15000);

        const handleInitMessage = (event: MessageEvent<unknown>) => {
          const line = typeof event.data === 'string' ? event.data.trim() : '';
          if (line === 'uciok') {
            worker.postMessage(`setoption name MultiPV value ${DEFAULT_MULTIPV}`);
            this.currentMultiPv = DEFAULT_MULTIPV;
            worker.postMessage('isready');
          } else if (line === 'readyok') {
            clearTimeout(initTimer);
            worker.removeEventListener('message', handleInitMessage);
            worker.addEventListener('message', this.handleWorkerMessage);
            resolve();
          }
        };

        worker.addEventListener('message', handleInitMessage);
        worker.addEventListener('error', (err) => {
          clearTimeout(initTimer);
          const errorObj = new Error(err.message || 'Stockfish worker failed to load.');
          this.failActiveAndQueue(errorObj);
          this.terminate();
          reject(errorObj);
        });

        worker.postMessage('uci');
      } catch (err) {
        this.terminate();
        reject(err instanceof Error ? err : new Error('Failed to start Stockfish worker.'));
      }
    });

    return this.readyPromise;
  }

  private handleWorkerMessage = (event: MessageEvent<unknown>) => {
    const line = typeof event.data === 'string' ? event.data.trim() : '';
    if (!line) return;

    if (line === 'readyok' && this.waitingForReady) {
      this.waitingForReady = false;
      this.isSearching = false;
      if (this.queued) {
        const next = this.queued;
        this.queued = null;
        this.startSearch(next);
      }
      return;
    }

    const active = this.active;
    if (!active) return;

    if (line.startsWith('info ')) {
      if (active.aborted) return;
      const parsed = parseStockfishInfoLine(line, active.search.fen);
      if (!parsed) return;

      active.linesByPv.set(parsed.multipv, parsed);

      const maxPvCollected = Math.min(active.search.multiPv, active.linesByPv.size);
      const isPrimaryUpdate = parsed.multipv === 1;
      if (
        active.search.onProgress &&
        parsed.depth >= 4 &&
        isPrimaryUpdate &&
        parsed.depth > active.lastProgressDepth &&
        maxPvCollected >= 1
      ) {
        active.lastProgressDepth = parsed.depth;
        active.search.onProgress(
          buildStockfishEvaluation(active.search.fen, active.linesByPv, parsed.depth)
        );
      }
      return;
    }

    if (line.startsWith('bestmove ')) {
      clearTimeout(active.timer);
      const bestMoveUci = line.split(/\s+/)[1];
      const finished = active;
      this.active = null;
      this.isSearching = false;

      if (!finished.aborted) {
        const evaluation = buildStockfishEvaluation(
          finished.search.fen,
          finished.linesByPv,
          finished.search.depth,
          bestMoveUci
        );
        finished.search.resolve(evaluation);
      }

      if (this.queued && !this.waitingForReady) {
        const next = this.queued;
        this.queued = null;
        this.startSearch(next);
      }
    }
  };

  private startSearch(search: PendingSearch) {
    if (!this.worker) {
      search.reject(new Error('Stockfish worker is unavailable.'));
      return;
    }
    if (search.signal?.aborted) {
      search.reject(createAbortError());
      return;
    }

    const linesByPv = new Map<number, ParsedUciInfo>();
    const timer = setTimeout(() => {
      if (this.active?.search === search) {
        this.active.aborted = true;
        this.worker?.postMessage('stop');
        this.active = null;
        this.isSearching = false;
        search.reject(new Error('Stockfish evaluation timed out.'));
      }
    }, SEARCH_TIMEOUT_MS);

    this.active = {
      search,
      linesByPv,
      lastProgressDepth: 0,
      timer,
      aborted: false,
    };
    this.isSearching = true;

    if (this.currentMultiPv !== search.multiPv) {
      this.currentMultiPv = search.multiPv;
      this.worker.postMessage(`setoption name MultiPV value ${search.multiPv}`);
    }
    this.worker.postMessage(`position fen ${search.fen}`);
    this.worker.postMessage(`go depth ${search.depth}`);
  }

  private failActiveAndQueue(error: Error) {
    if (this.active) {
      clearTimeout(this.active.timer);
      this.active.search.reject(error);
      this.active = null;
    }
    if (this.queued) {
      this.queued.reject(error);
      this.queued = null;
    }
    this.isSearching = false;
    this.waitingForReady = false;
  }

  public async analyze(fen: string, options: StockfishAnalyzeOptions = {}): Promise<StockfishEvaluation> {
    const chess = new Chess(fen);
    if (chess.isGameOver()) {
      return buildStockfishEvaluation(fen, new Map(), 0);
    }

    if (options.signal?.aborted) {
      throw createAbortError();
    }

    await this.ensureWorker();

    const depth = Math.max(4, Math.min(20, options.depth ?? DEFAULT_DEPTH));
    const multiPv = Math.max(1, Math.min(5, options.multiPv ?? DEFAULT_MULTIPV));

    return new Promise<StockfishEvaluation>((resolve, reject) => {
      const search: PendingSearch = {
        fen,
        depth,
        multiPv,
        signal: options.signal,
        onProgress: options.onProgress,
        resolve,
        reject,
      };

      const onAbort = () => {
        if (this.queued === search) {
          this.queued = null;
          reject(createAbortError());
        } else if (this.active?.search === search) {
          this.active.aborted = true;
          clearTimeout(this.active.timer);
          this.active = null;
          this.waitingForReady = true;
          this.worker?.postMessage('stop');
          this.worker?.postMessage('isready');
          reject(createAbortError());
        }
      };

      options.signal?.addEventListener('abort', onAbort, { once: true });

      if (this.isSearching || this.waitingForReady) {
        if (this.queued) {
          this.queued.reject(createAbortError());
        }
        this.queued = search;

        if (this.active && !this.active.aborted) {
          this.active.aborted = true;
          clearTimeout(this.active.timer);
          this.active.search.reject(createAbortError());
          this.active = null;
          this.waitingForReady = true;
          this.worker?.postMessage('stop');
          this.worker?.postMessage('isready');
        }
      } else {
        this.startSearch(search);
      }
    });
  }

  public terminate() {
    if (this.active) {
      clearTimeout(this.active.timer);
      this.active = null;
    }
    this.queued = null;
    this.isSearching = false;
    this.waitingForReady = false;
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    this.readyPromise = null;
  }
}

function createAbortError(): Error {
  const err = new Error('Stockfish search aborted');
  err.name = 'AbortError';
  return err;
}

const sharedClient = new StockfishWorkerClient();

/**
 * Evaluates a FEN position using the Stockfish 19 WASM Web Worker.
 */
export function analyzeWithStockfish(
  fen: string,
  options?: StockfishAnalyzeOptions
): Promise<StockfishEvaluation> {
  return sharedClient.analyze(fen, options);
}

/**
 * Terminates the shared Stockfish Web Worker instance.
 */
export function terminateStockfishWorker(): void {
  sharedClient.terminate();
}
