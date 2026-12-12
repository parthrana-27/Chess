import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
import { Chess } from 'chess.js';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

const require = createRequire(import.meta.url);
const loadStockfish = require('stockfish') as (
  flavor: string,
  onMessage?: (line: string) => void
) => {
  processCommand: (cmd: string) => void;
  terminate: () => void;
  listener?: (line: string) => void;
};

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '64kb' }));

// Lazy-initialized Gemini client on server side
function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// Health endpoint
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

interface ServerStockfishLine {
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

interface ServerStockfishEval {
  engine: string;
  centipawns: number;
  mateIn: number | null;
  depth: number;
  summary: string;
  bestMoveSan: string;
  bestMoveFrom: string;
  bestMoveTo: string;
  pv: string[];
  topLines: ServerStockfishLine[];
}

function formatServerEvalLabel(cp: number, mateIn: number | null): string {
  if (mateIn !== null) {
    return `${mateIn > 0 ? '+' : '-'}M${Math.abs(mateIn)}`;
  }
  const pawns = cp / 100;
  if (Math.abs(pawns) < 0.05) return '0.00';
  return `${pawns > 0 ? '+' : ''}${pawns.toFixed(2)}`;
}

function formatServerEvalSummary(cp: number, mateIn: number | null): string {
  const label = formatServerEvalLabel(cp, mateIn);
  const desc =
    mateIn !== null
      ? mateIn > 0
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

let serverSfEngine: ReturnType<typeof loadStockfish> | null = null;
let serverSfReadyPromise: Promise<ReturnType<typeof loadStockfish>> | null = null;
let serverSfListener: ((line: string) => void) | null = null;
let serverSfQueue: Promise<unknown> = Promise.resolve();

function resetServerStockfish() {
  if (serverSfEngine) {
    try {
      serverSfEngine.terminate();
    } catch {
      // ignore termination failure
    }
  }
  serverSfEngine = null;
  serverSfReadyPromise = null;
  serverSfListener = null;
}

function getServerStockfish(): Promise<ReturnType<typeof loadStockfish>> {
  if (serverSfReadyPromise) return serverSfReadyPromise;

  serverSfReadyPromise = new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      resetServerStockfish();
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
      if (trimmed === 'readyok' && !serverSfEngine) {
        if (originalFetch && typeof globalThis.fetch !== 'function') {
          globalThis.fetch = originalFetch;
        }
        clearTimeout(timer);
        serverSfEngine = engine;
        setTimeout(() => resolve(engine), 0);
        return;
      }
      if (serverSfListener) {
        serverSfListener(trimmed);
      }
    });

    if (originalFetch && typeof globalThis.fetch !== 'function') {
      globalThis.fetch = originalFetch;
    }

    engine.processCommand('uci');
  });

  return serverSfReadyPromise;
}

function evaluateFenWithStockfish(
  fen: string,
  depth = 12,
  multiPv = 3
): Promise<ServerStockfishEval> {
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

  const task = serverSfQueue.then(
    () =>
      new Promise<ServerStockfishEval>((resolve, reject) => {
        getServerStockfish()
          .then((engine) => {
            const linesByPv = new Map<
              number,
              { depth: number; cp: number; mateIn: number | null; pvUci: string[] }
            >();

            const timer = setTimeout(() => {
              serverSfListener = null;
              resetServerStockfish();
              reject(new Error('Stockfish analysis timed out.'));
            }, 12000);

            serverSfListener = (line: string) => {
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
                serverSfListener = null;

                const sorted = Array.from(linesByPv.entries()).sort((a, b) => a[0] - b[0]);
                const topLines: ServerStockfishLine[] = [];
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
                    scoreLabel: formatServerEvalLabel(info.cp, info.mateIn),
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
                  ? formatServerEvalSummary(primaryEntry.cp, primaryEntry.mateIn)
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

  serverSfQueue = task.catch(() => undefined);
  return task;
}

// Stockfish 19 position evaluation endpoint
app.post('/api/stockfish', async (req, res) => {
  try {
    const body = req.body ?? {};
    const fen = typeof body.fen === 'string' ? body.fen.trim() : '';
    const depth = typeof body.depth === 'number' ? body.depth : 12;
    const multiPv = typeof body.multiPv === 'number' ? body.multiPv : 3;

    if (!fen || fen.length > 120) {
      return res.status(400).json({ error: 'Invalid FEN string.' });
    }
    try {
      new Chess(fen);
    } catch {
      return res.status(400).json({ error: 'Illegal or malformed FEN string.' });
    }

    const evaluation = await evaluateFenWithStockfish(fen, depth, multiPv);
    return res.json(evaluation);
  } catch (error: unknown) {
    console.error('Stockfish API error:', error);
    const message = error instanceof Error ? error.message : 'Stockfish evaluation failed.';
    return res.status(500).json({ error: message });
  }
});

// Position-grounded AI Chess Coach endpoint
app.post('/api/coach', async (req, res) => {
  try {
    const body = req.body ?? {};
    const question = typeof body.question === 'string' ? body.question.trim() : '';
    const fen = typeof body.fen === 'string' ? body.fen.trim() : '';
    const openingName = typeof body.openingName === 'string' ? body.openingName.trim() : 'Starting Position';
    const eco = typeof body.eco === 'string' ? body.eco.trim() : '';
    const moveHistory = Array.isArray(body.moveHistory)
      ? body.moveHistory.filter((m: unknown): m is string => typeof m === 'string').slice(0, 80)
      : [];
    let evalSummary = typeof body.evalSummary === 'string' ? body.evalSummary.trim() : '0.00 (Equal)';
    let bestMove = typeof body.bestMove === 'string' ? body.bestMove.trim() : '';
    let pvLine = typeof body.pvLine === 'string' ? body.pvLine.trim() : '';
    let engineName = typeof body.engineName === 'string' ? body.engineName.trim() : '';
    let engineDepth = typeof body.engineDepth === 'number' ? body.engineDepth : 0;
    let topLinesText = Array.isArray(body.topLines)
      ? body.topLines
          .filter((item: unknown): item is string => typeof item === 'string')
          .slice(0, 5)
          .join('\n')
      : '';
    const history = Array.isArray(body.history)
      ? body.history
          .filter(
            (item: unknown): item is { role: 'user' | 'coach'; text: string } =>
              typeof item === 'object' &&
              item !== null &&
              ((item as { role?: unknown }).role === 'user' || (item as { role?: unknown }).role === 'coach') &&
              typeof (item as { text?: unknown }).text === 'string'
          )
          .slice(-6)
      : [];

    if (!question || question.length > 1000) {
      return res.status(400).json({ error: 'Please enter a chess question (1–1000 characters).' });
    }
    if (fen.length > 120) {
      return res.status(400).json({ error: 'Invalid FEN string.' });
    }

    const activeFen = fen || 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
    if (engineName !== 'Stockfish 19' || !bestMove) {
      try {
        const sfEval = await evaluateFenWithStockfish(activeFen, 12, 3);
        evalSummary = sfEval.summary;
        bestMove = sfEval.bestMoveSan || bestMove;
        pvLine = sfEval.pv.length ? sfEval.pv.join(' ') : pvLine;
        engineName = sfEval.engine;
        engineDepth = sfEval.depth;
        if (sfEval.topLines.length > 0) {
          topLinesText = sfEval.topLines
            .map((line) => `  #${line.multipv} [${line.scoreLabel}] ${line.pv.join(' ')}`)
            .join('\n');
        }
      } catch (sfErr) {
        console.warn('Server Stockfish fallback skipped:', sfErr);
      }
    }

    const wantStream = body.stream === true;
    const ai = getGeminiClient();

    const systemInstruction = `You are a titled Grandmaster chess opening coach for OpeningIQ.
Your coaching must be strictly grounded in the verified board position, opening metadata, and Stockfish 19 chess engine evaluation provided in the prompt.
Rules:
1. Never hallucinate illegal moves or claim a different evaluation than the Stockfish engine evaluation provided.
2. Reference specific squares and moves from the provided move history, FEN, and Stockfish principal variation / top candidate lines.
3. Always organize your answer using these exact markdown section headings in order (keep total length concise, ~150–230 words):
## Verdict
1–2 direct sentences answering the student's question with the Stockfish evaluation score.
## Key Ideas
2–3 crisp bullet points (- ) explaining pawn structure, piece activity, central control, or king safety.
## Candidate Moves
2–3 crisp bullet points (- ) comparing the top Stockfish candidate moves/lines and their trade-offs.
## Mistake to Avoid
1 concrete bullet or sentence highlighting a common mistake or trap to watch out for.
## Next Plan
1 concise takeaway sentence summarizing what to aim for next.`;

    const conversationContext = history
      .map((h: { role: 'user' | 'coach'; text: string }) => `${h.role === 'user' ? 'Student' : 'Coach'}: ${h.text.slice(0, 400)}`)
      .join('\n');

    const prompt = `Current Board Context:
- Opening: ${openingName}${eco ? ` (ECO ${eco})` : ''}
- Move Sequence: ${moveHistory.length ? moveHistory.join(' ') : 'Starting position'}
- FEN: ${activeFen}
- Engine: ${engineName || 'Stockfish 19'}${engineDepth ? ` (depth ${engineDepth})` : ''}
- Engine Evaluation: ${evalSummary}
- Engine Recommended Move: ${bestMove || 'Not computed'}
- Engine Principal Variation: ${pvLine || 'N/A'}
${topLinesText ? `- Top Candidate Lines:\n${topLinesText}` : ''}
${conversationContext ? `\nRecent Coaching Dialogue:\n${conversationContext}\n` : ''}
Student Question: ${question}`;

    if (wantStream) {
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders();

      let clientDisconnected = false;
      req.on('close', () => {
        clientDisconnected = true;
      });

      const sendEvent = (payload: Record<string, unknown>) => {
        if (clientDisconnected || res.writableEnded) return;
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      };

      sendEvent({
        type: 'meta',
        engineName: engineName || 'Stockfish 19',
        engineDepth,
        evalSummary,
        bestMove,
      });

      try {
        const stream = await ai.models.generateContentStream({
          model: 'gemini-4-hydrogen',
          contents: prompt,
          config: {
            systemInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        });

        let streamedChars = 0;
        for await (const chunk of stream) {
          if (clientDisconnected) break;
          const delta = chunk.text;
          if (delta) {
            streamedChars += delta.length;
            sendEvent({ type: 'delta', text: delta });
          }
        }

        if (!clientDisconnected && streamedChars === 0) {
          sendEvent({
            type: 'error',
            error: 'The chess coach returned an empty response. Please try again.',
          });
        } else {
          sendEvent({ type: 'done' });
        }
      } catch (streamErr: unknown) {
        console.error('AI Coach stream error:', streamErr);
        const streamMessage =
          streamErr instanceof Error ? streamErr.message : 'Unable to stream AI Chess Coach response.';
        sendEvent({ type: 'error', error: streamMessage });
      } finally {
        if (!res.writableEnded) res.end();
      }
      return;
    }

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });

    const answer = response.text?.trim();
    if (!answer) {
      return res.status(502).json({ error: 'The chess coach returned an empty response. Please try again.' });
    }

    return res.json({ answer });
  } catch (error: unknown) {
    console.error('AI Coach API error:', error);
    const message = error instanceof Error ? error.message : 'Unable to reach the AI Chess Coach.';
    const status = message.includes('GEMINI_API_KEY') ? 503 : 500;
    return res.status(status).json({ error: message });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`OpeningIQ server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
