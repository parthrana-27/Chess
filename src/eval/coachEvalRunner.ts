import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { evaluateFenWithStockfishNode } from '../chess/stockfishNode.ts';
import { COACH_EVAL_DATASET, type CoachEvalCase } from './coachDataset.ts';
import { gradeCoachResponse, type CoachGradeResult } from './coachGrader.ts';
import { buildCoachPrompt, COACH_SYSTEM_INSTRUCTION } from './coachPrompt.ts';

export type EvalRunMode = 'offline' | 'live';
export type EvalThinkingLevel = 'LOW' | 'MEDIUM';

export interface CoachEvalCaseResult {
  id: string;
  title: string;
  category: CoachEvalCase['category'];
  latencyMs: number;
  engineSummary: string;
  bestMoveSan: string;
  grade: CoachGradeResult;
  answerPreview: string;
}

export interface CoachEvalSuiteReport {
  mode: EvalRunMode;
  thinkingLevel: EvalThinkingLevel;
  depth: number;
  totalCases: number;
  passedCases: number;
  passRate: number;
  averageScore: number;
  averageLatencyMs: number;
  timestampIso: string;
  results: CoachEvalCaseResult[];
}

async function generateCoachLiveResponse(
  aiClient: GoogleGenAI,
  prompt: string,
  thinkingLevel: EvalThinkingLevel
): Promise<string> {
  const maxAttempts = 3;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const response = await aiClient.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          abortSignal: AbortSignal.timeout(35_000),
          systemInstruction: COACH_SYSTEM_INSTRUCTION,
          thinkingConfig: {
            thinkingLevel:
              thinkingLevel === 'MEDIUM' ? ThinkingLevel.MEDIUM : ThinkingLevel.LOW,
          },
        },
      });
      return response.text?.trim() || '';
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const isDailyQuota = msg.includes('PerDay') || msg.includes('RequestsPerDay');
      const isRateLimit =
        !isDailyQuota && (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED'));
      const isTransient = msg.includes('503') || msg.includes('UNAVAILABLE') || msg.includes('500');
      const isTimeout = msg.includes('TimeoutError') || msg.includes('aborted');
      if ((!isRateLimit && !isTransient && !isTimeout) || attempt === maxAttempts) {
        throw err;
      }
      // Respect Gemini Free Tier 5 RPM window on 429 or brief backoff on transient 5xx
      const retryMatch = msg.match(/"retryDelay"\s*:\s*"(\d+)s"/);
      const delaySeconds = isRateLimit
        ? retryMatch
          ? Math.min(65, Number(retryMatch[1]) + 2)
          : 38
        : attempt * 4;
      await new Promise((resolve) => setTimeout(resolve, delaySeconds * 1000));
    }
  }
  return '';
}

/**
 * Runs the AI Coach evaluation suite in either deterministic offline mode or live Gemini + Stockfish mode.
 */
export async function runCoachEvalSuite(options: {
  mode?: EvalRunMode;
  thinkingLevel?: EvalThinkingLevel;
  depth?: number;
  caseIds?: string[];
  aiClient?: GoogleGenAI;
  onCaseComplete?: (result: CoachEvalCaseResult, index: number, total: number) => void;
}): Promise<CoachEvalSuiteReport> {
  const mode: EvalRunMode = options.mode ?? 'offline';
  const thinkingLevel: EvalThinkingLevel = options.thinkingLevel ?? 'LOW';
  const depth = Math.max(6, Math.min(16, options.depth ?? 10));

  const cases =
    options.caseIds && options.caseIds.length > 0
      ? COACH_EVAL_DATASET.filter((c) => options.caseIds!.includes(c.id))
      : COACH_EVAL_DATASET;

  const results: CoachEvalCaseResult[] = [];

  for (const item of cases) {
    const startMs = Date.now();
    const sfEval = await evaluateFenWithStockfishNode(item.fen, depth, 3);

    let answer = item.offlineSampleAnswer;
    if (mode === 'live') {
      if (!options.aiClient) {
        throw new Error('GEMINI_API_KEY is not configured for live Coach evaluation.');
      }

      const topLinesText = sfEval.topLines
        .map((line) => `  #${line.multipv} [${line.scoreLabel}] ${line.pv.join(' ')}`)
        .join('\n');

      const prompt = buildCoachPrompt({
        openingName: item.openingName,
        eco: item.eco,
        moveHistory: item.moveHistory,
        fen: item.fen,
        engineName: sfEval.engine,
        engineDepth: sfEval.depth,
        evalSummary: sfEval.summary,
        bestMove: sfEval.bestMoveSan,
        pvLine: sfEval.pv.join(' '),
        topLinesText,
        history: item.history,
        question: item.question,
      });

      answer = await generateCoachLiveResponse(options.aiClient, prompt, thinkingLevel);
    }

    const latencyMs = Date.now() - startMs;
    const grade = gradeCoachResponse(answer, {
      fen: item.fen,
      moveHistory: item.moveHistory,
      centipawns: sfEval.centipawns,
      mateIn: sfEval.mateIn,
      bestMoveSan: sfEval.bestMoveSan,
      topMoveSans: sfEval.topLines.map((l) => l.bestMoveSan),
      pv: sfEval.pv,
    });

    const caseResult: CoachEvalCaseResult = {
      id: item.id,
      title: item.title,
      category: item.category,
      latencyMs,
      engineSummary: sfEval.summary,
      bestMoveSan: sfEval.bestMoveSan,
      grade,
      answerPreview: answer.slice(0, 260),
    };
    results.push(caseResult);
    options.onCaseComplete?.(caseResult, results.length, cases.length);
  }

  const totalCases = results.length;
  const passedCases = results.filter((r) => r.grade.passed).length;
  const passRate = totalCases > 0 ? Number((passedCases / totalCases).toFixed(2)) : 0;
  const averageScore =
    totalCases > 0
      ? Math.round(results.reduce((acc, r) => acc + r.grade.score, 0) / totalCases)
      : 0;
  const averageLatencyMs =
    totalCases > 0
      ? Math.round(results.reduce((acc, r) => acc + r.latencyMs, 0) / totalCases)
      : 0;

  return {
    mode,
    thinkingLevel,
    depth,
    totalCases,
    passedCases,
    passRate,
    averageScore,
    averageLatencyMs,
    timestampIso: new Date().toISOString(),
    results,
  };
}
