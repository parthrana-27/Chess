import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { Chess } from 'chess.js';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { evaluateFenWithStockfishNode } from './src/chess/stockfishNode.ts';
import {
  analyzeChessComOpenings,
  isValidChessComUsername,
  normalizeArchiveGame,
  normalizeChessComUsername,
  summarizeChessComRatings,
  type ChessComGameSummary,
  type ChessComSyncSnapshot,
  type RawChessComArchiveGame,
} from './src/chess/chessCom.ts';
import { buildCoachPrompt, COACH_SYSTEM_INSTRUCTION } from './src/eval/coachPrompt.ts';
import {
  runCoachEvalSuite,
  type EvalRunMode,
  type EvalThinkingLevel,
} from './src/eval/coachEvalRunner.ts';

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

    const evaluation = await evaluateFenWithStockfishNode(fen, depth, multiPv);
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
    const openingName =
      typeof body.openingName === 'string' ? body.openingName.trim() : 'Starting Position';
    const eco = typeof body.eco === 'string' ? body.eco.trim() : '';
    const moveHistory = Array.isArray(body.moveHistory)
      ? body.moveHistory.filter((m: unknown): m is string => typeof m === 'string').slice(0, 80)
      : [];
    let evalSummary =
      typeof body.evalSummary === 'string' ? body.evalSummary.trim() : '0.00 (Equal)';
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
              ((item as { role?: unknown }).role === 'user' ||
                (item as { role?: unknown }).role === 'coach') &&
              typeof (item as { text?: unknown }).text === 'string'
          )
          .slice(-6)
      : [];

    if (!question || question.length > 1000) {
      return res
        .status(400)
        .json({ error: 'Please enter a chess question (1–1000 characters).' });
    }
    if (fen.length > 120) {
      return res.status(400).json({ error: 'Invalid FEN string.' });
    }

    const activeFen = fen || 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
    if (engineName !== 'Stockfish 19' || !bestMove) {
      try {
        const sfEval = await evaluateFenWithStockfishNode(activeFen, 12, 3);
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
    const prompt = buildCoachPrompt({
      openingName,
      eco,
      moveHistory,
      fen: activeFen,
      engineName: engineName || 'Stockfish 19',
      engineDepth,
      evalSummary,
      bestMove,
      pvLine,
      topLinesText,
      history,
      question,
    });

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
            systemInstruction: COACH_SYSTEM_INSTRUCTION,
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
          streamErr instanceof Error
            ? streamErr.message
            : 'Unable to stream AI Chess Coach response.';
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
        systemInstruction: COACH_SYSTEM_INSTRUCTION,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });

    const answer = response.text?.trim();
    if (!answer) {
      return res
        .status(502)
        .json({ error: 'The chess coach returned an empty response. Please try again.' });
    }

    return res.json({ answer });
  } catch (error: unknown) {
    console.error('AI Coach API error:', error);
    const message = error instanceof Error ? error.message : 'Unable to reach the AI Chess Coach.';
    const status = message.includes('GEMINI_API_KEY') ? 503 : 500;
    return res.status(status).json({ error: message });
  }
});

// Automated AI Coach evaluation suite endpoint
app.post('/api/eval/coach', async (req, res) => {
  try {
    const body = req.body ?? {};
    const mode: EvalRunMode = body.mode === 'live' ? 'live' : 'offline';
    const thinkingLevel: EvalThinkingLevel =
      body.thinkingLevel === 'MEDIUM' ? 'MEDIUM' : 'LOW';
    const depth = typeof body.depth === 'number' ? body.depth : 10;
    const caseIds = Array.isArray(body.caseIds)
      ? body.caseIds.filter((id: unknown): id is string => typeof id === 'string').slice(0, 20)
      : undefined;

    const aiClient = mode === 'live' ? getGeminiClient() : undefined;
    const report = await runCoachEvalSuite({
      mode,
      thinkingLevel,
      depth,
      caseIds,
      aiClient,
    });

    return res.json(report);
  } catch (error: unknown) {
    console.error('Coach Eval API error:', error);
    const message = error instanceof Error ? error.message : 'Coach eval run failed.';
    const status = message.includes('GEMINI_API_KEY') ? 503 : 500;
    return res.status(status).json({ error: message });
  }
});

// Chess.com public profile, ratings, recent games & opening weakness endpoint
app.get('/api/chesscom/player/:username', async (req, res) => {
  try {
    const username = normalizeChessComUsername(req.params.username ?? '');
    if (!isValidChessComUsername(username)) {
      return res.status(400).json({ error: 'Enter a valid Chess.com username (e.g. hikaru).' });
    }

    const headers = {
      'User-Agent': 'OpeningIQ/1.0 (chess opening trainer)',
      Accept: 'application/json',
    };

    const profileRes = await fetch(`https://api.chess.com/pub/player/${encodeURIComponent(username)}`, {
      headers,
      signal: AbortSignal.timeout(10_000),
    });

    if (profileRes.status === 404) {
      return res.status(404).json({ error: `Chess.com player "${username}" was not found.` });
    }
    if (!profileRes.ok) {
      return res.status(502).json({ error: `Chess.com API returned status ${profileRes.status}.` });
    }

    const profile = (await profileRes.json()) as {
      username?: string;
      name?: string;
      avatar?: string;
      title?: string;
      url?: string;
      country?: string;
    };

    const [statsRes, archivesRes] = await Promise.all([
      fetch(`https://api.chess.com/pub/player/${encodeURIComponent(username)}/stats`, {
        headers,
        signal: AbortSignal.timeout(10_000),
      }).catch(() => null),
      fetch(`https://api.chess.com/pub/player/${encodeURIComponent(username)}/games/archives`, {
        headers,
        signal: AbortSignal.timeout(10_000),
      }).catch(() => null),
    ]);

    const statsJson =
      statsRes && statsRes.ok ? ((await statsRes.json()) as Record<string, unknown>) : {};
    const ratingSummary = summarizeChessComRatings(statsJson);

    const archivesJson =
      archivesRes && archivesRes.ok
        ? ((await archivesRes.json()) as { archives?: string[] })
        : { archives: [] };
    const archiveUrls = Array.isArray(archivesJson.archives) ? archivesJson.archives.slice(-2).reverse() : [];

    const recentGames: ChessComGameSummary[] = [];
    for (const archiveUrl of archiveUrls) {
      if (recentGames.length >= 40) break;
      try {
        const monthRes = await fetch(archiveUrl, {
          headers,
          signal: AbortSignal.timeout(12_000),
        });
        if (!monthRes.ok) continue;
        const monthJson = (await monthRes.json()) as { games?: RawChessComArchiveGame[] };
        const monthGames = Array.isArray(monthJson.games) ? [...monthJson.games].reverse() : [];
        for (let i = 0; i < monthGames.length; i++) {
          const normalized = normalizeArchiveGame(monthGames[i], username, i);
          if (normalized) {
            recentGames.push(normalized);
            if (recentGames.length >= 40) break;
          }
        }
      } catch {
        // Ignore transient monthly archive failure and keep collected games
      }
    }

    recentGames.sort((a, b) => b.endTime - a.endTime);

    const countryMatch = typeof profile.country === 'string' ? profile.country.match(/\/([A-Z]{2})$/i) : null;
    const snapshot: ChessComSyncSnapshot = {
      username: profile.username ?? username,
      displayName: profile.name?.trim() || profile.username || username,
      avatarUrl: profile.avatar,
      title: profile.title,
      profileUrl: profile.url ?? `https://www.chess.com/member/${username}`,
      countryCode: countryMatch ? countryMatch[1].toUpperCase() : undefined,
      primaryTimeClass: ratingSummary.primaryTimeClass,
      primaryRating: ratingSummary.primaryRating,
      recommendedSparElo: ratingSummary.recommendedSparElo,
      ratings: ratingSummary.ratings,
      recentGames,
      openingWeaknesses: analyzeChessComOpenings(recentGames),
      syncedAtIso: new Date().toISOString(),
    };

    return res.json(snapshot);
  } catch (error: unknown) {
    console.error('Chess.com sync error:', error);
    const message = error instanceof Error ? error.message : 'Unable to reach Chess.com public API.';
    return res.status(502).json({ error: message });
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
