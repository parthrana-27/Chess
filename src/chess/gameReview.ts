import { Chess } from 'chess.js';
import { analyzePosition } from './evaluator';
import { analyzeWithStockfish } from './stockfish';
import type { EngineEvaluation } from './types';
import { formatEvalScore } from '../lib/utils';

export type MoveClassification = 'best' | 'good' | 'inaccuracy' | 'mistake' | 'blunder';

export interface ReviewedPly {
  ply: number; // 1-based ply index
  moveNumber: number;
  mover: 'w' | 'b';
  san: string;
  from: string;
  to: string;
  fenBefore: string;
  fenAfter: string;
  evalBeforeCp: number;
  evalBeforeMate: number | null;
  evalAfterCp: number;
  evalAfterMate: number | null;
  evalLabel: string;
  chartPawns: number; // White-perspective clamped [-8, +8] pawns for plotting
  cpLoss: number;
  classification: MoveClassification;
  bestMoveSan: string;
  bestMoveFrom: string;
  bestMoveTo: string;
  pv: string[];
  summary: string;
}

export interface SideReviewStats {
  accuracy: number;
  best: number;
  good: number;
  inaccuracy: number;
  mistake: number;
  blunder: number;
}

export interface GameReviewSummary {
  white: SideReviewStats;
  black: SideReviewStats;
  biggestTurningPoint: ReviewedPly | null;
}

export interface SampleReviewGame {
  id: string;
  title: string;
  subtitle: string;
  pgn: string;
}

export const SAMPLE_REVIEW_GAMES: SampleReviewGame[] = [
  {
    id: 'fried-liver-blunder',
    title: 'Italian Trap & King Hunt',
    subtitle: 'White punishes a tactical error on f7',
    pgn: '1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. Ng5 d5 5. exd5 Nxd5 6. Nxf7 Kxf7 7. Qf3+ Ke6 8. Nc3 Nb4 9. Qe4 c6 10. a3 Na6 11. d4',
  },
  {
    id: 'opera-game',
    title: 'Paul Morphy — Opera Game (1858)',
    subtitle: 'Classic rapid development & tactical finish',
    pgn: '1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8#',
  },
];

const MATE_CLAMP_CP = 1500;

/**
 * Converts centipawns or mate-in-N to a bounded White-perspective centipawn score.
 */
export function normalizeEvalCp(centipawns: number, mateIn: number | null): number {
  if (mateIn !== null) {
    if (mateIn === 0) return centipawns >= 0 ? MATE_CLAMP_CP : -MATE_CLAMP_CP;
    const distancePenalty = Math.min(200, Math.abs(mateIn) * 15);
    return mateIn > 0 ? MATE_CLAMP_CP - distancePenalty : -(MATE_CLAMP_CP - distancePenalty);
  }
  return Math.max(-MATE_CLAMP_CP, Math.min(MATE_CLAMP_CP, centipawns));
}

/**
 * Classifies a played move from before/after engine evaluations.
 */
export function classifyMoveFromEval(params: {
  mover: 'w' | 'b';
  playedSan: string;
  bestMoveSan: string;
  beforeCp: number;
  beforeMate: number | null;
  afterCp: number;
  afterMate: number | null;
}): { cpLoss: number; classification: MoveClassification } {
  const { mover, playedSan, bestMoveSan, beforeCp, beforeMate, afterCp, afterMate } = params;

  const beforeNorm = normalizeEvalCp(beforeCp, beforeMate);
  const afterNorm = normalizeEvalCp(afterCp, afterMate);

  const cpLoss =
    mover === 'w' ? Math.max(0, beforeNorm - afterNorm) : Math.max(0, afterNorm - beforeNorm);

  // Allowed a forced mate for the opponent that wasn't already forced before
  const opponentForcedMateNow =
    afterMate !== null && ((mover === 'w' && afterMate < 0) || (mover === 'b' && afterMate > 0));
  const opponentForcedMateBefore =
    beforeMate !== null && ((mover === 'w' && beforeMate < 0) || (mover === 'b' && beforeMate > 0));

  if (opponentForcedMateNow && !opponentForcedMateBefore) {
    return { cpLoss: Math.max(cpLoss, 300), classification: 'blunder' };
  }

  if (playedSan === bestMoveSan || cpLoss <= 15) {
    return { cpLoss, classification: 'best' };
  }
  if (cpLoss <= 45) {
    return { cpLoss, classification: 'good' };
  }
  if (cpLoss <= 110) {
    return { cpLoss, classification: 'inaccuracy' };
  }
  if (cpLoss <= 240) {
    return { cpLoss, classification: 'mistake' };
  }
  return { cpLoss, classification: 'blunder' };
}

function buildSideStats(plies: ReviewedPly[]): SideReviewStats {
  const counts = { best: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 0 };
  if (plies.length === 0) {
    return { accuracy: 100, ...counts };
  }

  let totalScore = 0;
  for (const p of plies) {
    counts[p.classification] += 1;
    // Smooth per-move accuracy decay by centipawn loss
    const moveAcc = Math.max(0, Math.min(100, 100 * Math.exp(-0.004 * p.cpLoss)));
    totalScore += moveAcc;
  }

  return {
    accuracy: Math.round(totalScore / plies.length),
    ...counts,
  };
}

/**
 * Computes per-side accuracy, classification totals, and the largest turning-point swing.
 */
export function summarizeGameReview(plies: ReviewedPly[]): GameReviewSummary {
  const whitePlies = plies.filter((p) => p.mover === 'w');
  const blackPlies = plies.filter((p) => p.mover === 'b');

  let biggestTurningPoint: ReviewedPly | null = null;
  for (const ply of plies) {
    if (!biggestTurningPoint || ply.cpLoss > biggestTurningPoint.cpLoss) {
      biggestTurningPoint = ply;
    }
  }

  return {
    white: buildSideStats(whitePlies),
    black: buildSideStats(blackPlies),
    biggestTurningPoint,
  };
}

async function evaluatePositionForReview(
  fen: string,
  depth: number,
  signal?: AbortSignal
): Promise<EngineEvaluation> {
  try {
    return await analyzeWithStockfish(fen, { depth, multiPv: 1, signal });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw err;
    }
    try {
      const res = await fetch('/api/stockfish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fen, depth: Math.min(10, depth), multiPv: 1 }),
        signal,
      });
      if (res.ok) {
        return (await res.json()) as EngineEvaluation;
      }
    } catch {
      // Fall back to local evaluator below
    }
    return analyzePosition(fen, 2);
  }
}

/**
 * Runs Stockfish 19 across every ply of a validated SAN move list and yields move reviews.
 */
export async function reviewGameMoves(
  moves: string[],
  options: {
    depth?: number;
    signal?: AbortSignal;
    onProgress?: (completed: number, total: number, partialPlies: ReviewedPly[]) => void;
  } = {}
): Promise<ReviewedPly[]> {
  const depth = options.depth ?? 10;
  const chess = new Chess();
  const transitions: Array<{
    ply: number;
    moveNumber: number;
    mover: 'w' | 'b';
    san: string;
    from: string;
    to: string;
    fenBefore: string;
    fenAfter: string;
  }> = [];

  for (let i = 0; i < moves.length; i++) {
    const fenBefore = chess.fen();
    const played = chess.move(moves[i]);
    if (!played) break;
    transitions.push({
      ply: i + 1,
      moveNumber: Math.floor(i / 2) + 1,
      mover: played.color,
      san: played.san,
      from: played.from,
      to: played.to,
      fenBefore,
      fenAfter: chess.fen(),
    });
  }

  if (transitions.length === 0) return [];

  const totalPositions = transitions.length + 1;
  const evals: EngineEvaluation[] = [];
  const startEval = await evaluatePositionForReview(transitions[0].fenBefore, depth, options.signal);
  evals.push(startEval);
  options.onProgress?.(1, totalPositions, []);

  const reviewed: ReviewedPly[] = [];
  for (let i = 0; i < transitions.length; i++) {
    if (options.signal?.aborted) {
      const abortErr = new Error('Game review aborted');
      abortErr.name = 'AbortError';
      throw abortErr;
    }

    const t = transitions[i];
    const beforeEval = evals[i];
    const afterEval = await evaluatePositionForReview(t.fenAfter, depth, options.signal);
    evals.push(afterEval);

    const { cpLoss, classification } = classifyMoveFromEval({
      mover: t.mover,
      playedSan: t.san,
      bestMoveSan: beforeEval.bestMoveSan,
      beforeCp: beforeEval.centipawns,
      beforeMate: beforeEval.mateIn,
      afterCp: afterEval.centipawns,
      afterMate: afterEval.mateIn,
    });

    const clampedCp = Math.max(-800, Math.min(800, normalizeEvalCp(afterEval.centipawns, afterEval.mateIn)));
    reviewed.push({
      ply: t.ply,
      moveNumber: t.moveNumber,
      mover: t.mover,
      san: t.san,
      from: t.from,
      to: t.to,
      fenBefore: t.fenBefore,
      fenAfter: t.fenAfter,
      evalBeforeCp: beforeEval.centipawns,
      evalBeforeMate: beforeEval.mateIn,
      evalAfterCp: afterEval.centipawns,
      evalAfterMate: afterEval.mateIn,
      evalLabel: formatEvalScore(afterEval.centipawns, afterEval.mateIn),
      chartPawns: Number((clampedCp / 100).toFixed(2)),
      cpLoss,
      classification,
      bestMoveSan: beforeEval.bestMoveSan,
      bestMoveFrom: beforeEval.bestMoveFrom,
      bestMoveTo: beforeEval.bestMoveTo,
      pv: beforeEval.pv,
      summary: afterEval.summary,
    });

    options.onProgress?.(i + 2, totalPositions, [...reviewed]);
  }

  return reviewed;
}
