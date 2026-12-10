import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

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
    const evalSummary = typeof body.evalSummary === 'string' ? body.evalSummary.trim() : '0.00 (Equal)';
    const bestMove = typeof body.bestMove === 'string' ? body.bestMove.trim() : '';
    const pvLine = typeof body.pvLine === 'string' ? body.pvLine.trim() : '';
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

    const ai = getGeminiClient();

    const systemInstruction = `You are a titled Grandmaster chess opening coach for OpeningIQ.
Your coaching must be strictly grounded in the verified board position, opening metadata, and chess engine evaluation provided in the prompt.
Rules:
1. Never hallucinate illegal moves or claim a different evaluation than the engine evaluation provided.
2. Explain chess concepts clearly and concretely: pawn structure, piece development, central control, king safety, typical middlegame plans, common beginner mistakes, and comparisons with related openings.
3. Reference specific squares and moves from the provided PGN history, FEN, and engine line.
4. Keep responses concise, structured, and high-signal (around 140–240 words) using short paragraphs or crisp bullet points with clear headings when helpful.`;

    const conversationContext = history
      .map((h: { role: 'user' | 'coach'; text: string }) => `${h.role === 'user' ? 'Student' : 'Coach'}: ${h.text.slice(0, 400)}`)
      .join('\n');

    const prompt = `Current Board Context:
- Opening: ${openingName}${eco ? ` (ECO ${eco})` : ''}
- Move Sequence: ${moveHistory.length ? moveHistory.join(' ') : 'Starting position'}
- FEN: ${fen || 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'}
- Engine Evaluation: ${evalSummary}
- Engine Recommended Move: ${bestMove || 'Not computed'}
- Engine Principal Variation: ${pvLine || 'N/A'}
${conversationContext ? `\nRecent Coaching Dialogue:\n${conversationContext}\n` : ''}
Student Question: ${question}`;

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
