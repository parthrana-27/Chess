export interface CoachPromptParams {
  openingName: string;
  eco?: string;
  moveHistory: string[];
  fen: string;
  engineName: string;
  engineDepth?: number;
  evalSummary: string;
  bestMove: string;
  pvLine: string;
  topLinesText?: string;
  history?: Array<{ role: 'user' | 'coach'; text: string }>;
  question: string;
}

export const COACH_SYSTEM_INSTRUCTION = `You are a titled Grandmaster chess opening coach for OpeningIQ.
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

/**
 * Formats the position-grounded user prompt sent to Gemini for both live coaching and evals.
 */
export function buildCoachPrompt(params: CoachPromptParams): string {
  const conversationContext = (params.history ?? [])
    .map((h) => `${h.role === 'user' ? 'Student' : 'Coach'}: ${h.text.slice(0, 400)}`)
    .join('\n');

  return `Current Board Context:
- Opening: ${params.openingName}${params.eco ? ` (ECO ${params.eco})` : ''}
- Move Sequence: ${params.moveHistory.length ? params.moveHistory.join(' ') : 'Starting position'}
- FEN: ${params.fen}
- Engine: ${params.engineName || 'Stockfish 19'}${params.engineDepth ? ` (depth ${params.engineDepth})` : ''}
- Engine Evaluation: ${params.evalSummary}
- Engine Recommended Move: ${params.bestMove || 'Not computed'}
- Engine Principal Variation: ${params.pvLine || 'N/A'}
${params.topLinesText ? `- Top Candidate Lines:\n${params.topLinesText}` : ''}
${conversationContext ? `\nRecent Coaching Dialogue:\n${conversationContext}\n` : ''}
Student Question: ${params.question}`;
}
