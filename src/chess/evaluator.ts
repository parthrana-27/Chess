import { Chess, type Move } from 'chess.js';
import type {
  AchievementDef,
  EngineEvaluation,
  MoveNode,
  OpeningMasteryRecord,
} from './types';
import { formatEvalScore } from '../lib/utils';

// Standard piece values (centipawns)
const PIECE_VALUES: Record<string, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

// Piece-square tables from White's perspective (rank 8 at index 0, rank 1 at index 7)
const PST_PAWN = [
  0, 0, 0, 0, 0, 0, 0, 0,
  50, 50, 50, 50, 50, 50, 50, 50,
  10, 10, 20, 30, 30, 20, 10, 10,
  5, 5, 10, 27, 27, 10, 5, 5,
  0, 0, 0, 24, 24, 0, 0, 0,
  5, -5, -10, 0, 0, -10, -5, 5,
  5, 10, 10, -20, -20, 10, 10, 5,
  0, 0, 0, 0, 0, 0, 0, 0,
];

const PST_KNIGHT = [
  -50, -40, -30, -30, -30, -30, -40, -50,
  -40, -20, 0, 0, 0, 0, -20, -40,
  -30, 0, 12, 16, 16, 12, 0, -30,
  -30, 5, 16, 22, 22, 16, 5, -30,
  -30, 0, 16, 22, 22, 16, 0, -30,
  -30, 5, 12, 16, 16, 12, 5, -30,
  -40, -20, 0, 5, 5, 0, -20, -40,
  -50, -40, -30, -30, -30, -30, -40, -50,
];

const PST_BISHOP = [
  -20, -10, -10, -10, -10, -10, -10, -20,
  -10, 0, 0, 0, 0, 0, 0, -10,
  -10, 0, 8, 12, 12, 8, 0, -10,
  -10, 6, 6, 12, 12, 6, 6, -10,
  -10, 0, 12, 12, 12, 12, 0, -10,
  -10, 10, 10, 10, 10, 10, 10, -10,
  -10, 6, 0, 0, 0, 0, 6, -10,
  -20, -10, -10, -10, -10, -10, -10, -20,
];

const PST_ROOK = [
  0, 0, 0, 0, 0, 0, 0, 0,
  5, 10, 10, 10, 10, 10, 10, 5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  0, 0, 0, 6, 6, 0, 0, 0,
];

const PST_QUEEN = [
  -20, -10, -10, -5, -5, -10, -10, -20,
  -10, 0, 0, 0, 0, 0, 0, -10,
  -10, 0, 5, 5, 5, 5, 0, -10,
  -5, 0, 5, 5, 5, 5, 0, -5,
  0, 0, 5, 5, 5, 5, 0, -5,
  -10, 5, 5, 5, 5, 5, 0, -10,
  -10, 0, 5, 0, 0, 0, 0, -10,
  -20, -10, -10, -5, -5, -10, -10, -20,
];

const PST_KING = [
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -20, -30, -30, -40, -40, -30, -30, -20,
  -10, -20, -20, -20, -20, -20, -20, -10,
  20, 20, 0, 0, 0, 0, 20, 20,
  20, 30, 10, 0, 0, 10, 30, 20,
];

const PST_MAP: Record<string, number[]> = {
  p: PST_PAWN,
  n: PST_KNIGHT,
  b: PST_BISHOP,
  r: PST_ROOK,
  q: PST_QUEEN,
  k: PST_KING,
};

const MATE_SCORE = 100000;

export function evaluateBoardStatic(chess: Chess): number {
  if (chess.isCheckmate()) {
    return chess.turn() === 'w' ? -MATE_SCORE : MATE_SCORE;
  }
  if (chess.isDraw() || chess.isStalemate() || chess.isThreefoldRepetition()) {
    return 0;
  }

  const board = chess.board();
  let score = 0;
  let whiteBishops = 0;
  let blackBishops = 0;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board[r][c];
      if (!piece) continue;
      const base = PIECE_VALUES[piece.type] ?? 0;
      const pst = PST_MAP[piece.type];
      const idx = piece.color === 'w' ? r * 8 + c : (7 - r) * 8 + c;
      const positional = pst ? pst[idx] : 0;
      if (piece.color === 'w') {
        score += base + positional;
        if (piece.type === 'b') whiteBishops++;
      } else {
        score -= base + positional;
        if (piece.type === 'b') blackBishops++;
      }
    }
  }

  // Bishop pair bonus
  if (whiteBishops >= 2) score += 30;
  if (blackBishops >= 2) score -= 30;

  return score;
}

function scoreMoveForOrdering(move: Move): number {
  let score = 0;
  if (move.captured) {
    score += 10 * (PIECE_VALUES[move.captured] ?? 100) - (PIECE_VALUES[move.piece] ?? 100);
  }
  if (move.promotion) {
    score += 800;
  }
  if (move.san.includes('+')) {
    score += 120;
  }
  return score;
}

function negamax(
  chess: Chess,
  depth: number,
  alpha: number,
  beta: number,
  ply: number
): { score: number; pv: string[] } {
  if (chess.isCheckmate()) {
    return { score: -(MATE_SCORE - ply), pv: [] };
  }
  if (chess.isDraw() || chess.isStalemate()) {
    return { score: 0, pv: [] };
  }
  if (depth === 0) {
    const raw = evaluateBoardStatic(chess);
    return { score: chess.turn() === 'w' ? raw : -raw, pv: [] };
  }

  const moves = chess.moves({ verbose: true });
  moves.sort((a, b) => scoreMoveForOrdering(b) - scoreMoveForOrdering(a));

  let bestScore = -Infinity;
  let bestPv: string[] = [];

  for (const move of moves) {
    chess.move(move);
    const child = negamax(chess, depth - 1, -beta, -alpha, ply + 1);
    const score = -child.score;
    chess.undo();

    if (score > bestScore) {
      bestScore = score;
      bestPv = [move.san, ...child.pv];
    }
    if (score > alpha) {
      alpha = score;
    }
    if (alpha >= beta) {
      break;
    }
  }

  return { score: bestScore, pv: bestPv };
}

export function analyzePosition(fen: string, depth = 3): EngineEvaluation {
  const chess = new Chess(fen);
  if (chess.isGameOver()) {
    const mateIn = chess.isCheckmate() ? 0 : null;
    const cp = chess.isCheckmate() ? (chess.turn() === 'w' ? -MATE_SCORE : MATE_SCORE) : 0;
    return {
      centipawns: cp,
      mateIn,
      bestMoveSan: '',
      bestMoveFrom: '',
      bestMoveTo: '',
      pv: [],
      depth,
      summary: chess.isCheckmate()
        ? chess.turn() === 'w'
          ? 'Black wins by checkmate'
          : 'White wins by checkmate'
        : 'Draw',
    };
  }

  const clampedDepth = Math.max(1, Math.min(4, depth));
  const result = negamax(chess, clampedDepth, -Infinity, Infinity, 0);
  const sideMultiplier = chess.turn() === 'w' ? 1 : -1;
  const whiteCentipawns = result.score * sideMultiplier;

  let mateIn: number | null = null;
  if (Math.abs(whiteCentipawns) > MATE_SCORE - 200) {
    const pliesToMate = MATE_SCORE - Math.abs(whiteCentipawns);
    const movesToMate = Math.max(1, Math.ceil(pliesToMate / 2));
    mateIn = whiteCentipawns > 0 ? movesToMate : -movesToMate;
  }

  const bestMoveSan = result.pv[0] ?? '';
  let bestMoveFrom = '';
  let bestMoveTo = '';
  if (bestMoveSan) {
    const moveObj = chess.moves({ verbose: true }).find((m) => m.san === bestMoveSan);
    if (moveObj) {
      bestMoveFrom = moveObj.from;
      bestMoveTo = moveObj.to;
    }
  }

  const evalLabel = formatEvalScore(whiteCentipawns, mateIn);
  const advantageText =
    mateIn !== null
      ? mateIn > 0
        ? 'White has forced mate'
        : 'Black has forced mate'
      : whiteCentipawns > 120
        ? 'Clear advantage for White'
        : whiteCentipawns > 40
          ? 'Slight edge for White'
          : whiteCentipawns < -120
            ? 'Clear advantage for Black'
            : whiteCentipawns < -40
              ? 'Slight edge for Black'
              : 'Balanced position';

  return {
    centipawns: whiteCentipawns,
    mateIn,
    bestMoveSan,
    bestMoveFrom,
    bestMoveTo,
    pv: result.pv,
    depth: clampedDepth,
    summary: `${evalLabel} (${advantageText})`,
  };
}

// Convert MoveNode tree into flattened mainline path
export function getMainLineNodes(tree: MoveNode[]): MoveNode[] {
  const path: MoveNode[] = [];
  let currentList: MoveNode[] | undefined = tree;
  while (currentList && currentList.length > 0) {
    const head: MoveNode = currentList[0];
    path.push(head);
    currentList = head.children;
  }
  return path;
}

// Find path of MoveNodes from root to a specific nodeId
export function findPathToNode(tree: MoveNode[], targetId: string): MoveNode[] | null {
  for (const node of tree) {
    if (node.id === targetId) return [node];
    if (node.children) {
      const sub = findPathToNode(node.children, targetId);
      if (sub) return [node, ...sub];
    }
  }
  return null;
}

// Get FEN after applying a list of SAN moves
export function getFenFromMoves(moves: string[]): string {
  const chess = new Chess();
  for (const san of moves) {
    chess.move(san);
  }
  return chess.fen();
}

// Parse PGN string into validated SAN move array
export function parsePgnMoves(
  pgn: string,
  maxMoves = 60
): { ok: true; moves: string[]; pgn: string } | { ok: false; error: string } {
  const trimmed = pgn.trim();
  if (!trimmed) {
    return { ok: false, error: 'Please paste a PGN or move sequence.' };
  }
  try {
    const chess = new Chess();
    chess.loadPgn(trimmed);
    const history = chess.history();
    if (history.length === 0) {
      return { ok: false, error: 'No legal moves were found in the PGN.' };
    }
    const sliced = history.slice(0, maxMoves);
    return {
      ok: true,
      moves: sliced,
      pgn: formatMovesToPgn(sliced),
    };
  } catch {
    // Fallback: try tokenizing raw SAN moves like "1. e4 e5 2. Nf3 Nc6"
    try {
      const chess = new Chess();
      const tokens = trimmed
        .replace(/\{[^}]*\}/g, ' ')
        .replace(/\([^)]*\)/g, ' ')
        .replace(/\d+\.(\.\.)?/g, ' ')
        .replace(/(1-0|0-1|1\/2-1\/2|\*)$/g, ' ')
        .trim()
        .split(/\s+/)
        .filter(Boolean);
      if (tokens.length === 0) {
        return { ok: false, error: 'Could not find any moves in that input.' };
      }
      for (const token of tokens.slice(0, maxMoves)) {
        chess.move(token);
      }
      const history = chess.history();
      return { ok: true, moves: history, pgn: formatMovesToPgn(history) };
    } catch {
      return { ok: false, error: 'Invalid PGN or illegal chess move sequence.' };
    }
  }
}

export function formatMovesToPgn(moves: string[]): string {
  const parts: string[] = [];
  for (let i = 0; i < moves.length; i += 2) {
    const moveNum = Math.floor(i / 2) + 1;
    const white = moves[i];
    const black = moves[i + 1];
    parts.push(black ? `${moveNum}. ${white} ${black}` : `${moveNum}. ${white}`);
  }
  return parts.join(' ');
}

// SM-2 Spaced Repetition calculation
export function updateSpacedRepetition(
  prev: OpeningMasteryRecord | undefined,
  openingId: string,
  correctMoves: number,
  totalMoves: number,
  weakMoveIndices: number[],
  todayIso: string
): OpeningMasteryRecord {
  const accuracy = totalMoves > 0 ? Math.round((correctMoves / totalMoves) * 100) : 0;
  const quality = accuracy >= 95 ? 5 : accuracy >= 80 ? 4 : accuracy >= 65 ? 3 : accuracy >= 40 ? 2 : 1;

  const prevEase = prev?.easeFactor ?? 2.5;
  const prevInterval = prev?.intervalDays ?? 0;
  const sessionsCompleted = (prev?.sessionsCompleted ?? 0) + 1;

  const nextEase = Math.max(
    1.3,
    Math.min(3.5, Number((prevEase + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02))).toFixed(2)))
  );

  let nextInterval: number;
  if (quality < 3) {
    nextInterval = 1;
  } else if (prevInterval === 0) {
    nextInterval = 1;
  } else if (prevInterval === 1) {
    nextInterval = 3;
  } else {
    nextInterval = Math.round(prevInterval * nextEase);
  }

  const baseDate = new Date(`${todayIso}T00:00:00Z`);
  baseDate.setUTCDate(baseDate.getUTCDate() + nextInterval);
  const nextReviewDate = baseDate.toISOString().slice(0, 10);

  const prevMastery = prev?.masteryPercent ?? 0;
  const blended = prev
    ? Math.round(prevMastery * 0.45 + accuracy * 0.55)
    : Math.round(accuracy * 0.85);
  const masteryPercent = Math.max(0, Math.min(100, blended));

  const mergedWeak = Array.from(new Set([...(prev?.weakMoveIndices ?? []), ...weakMoveIndices])).slice(0, 40);

  return {
    openingId,
    masteryPercent,
    sessionsCompleted,
    correctMoves: (prev?.correctMoves ?? 0) + correctMoves,
    totalMoves: (prev?.totalMoves ?? 0) + totalMoves,
    easeFactor: nextEase,
    intervalDays: nextInterval,
    nextReviewDate,
    weakMoveIndices: accuracy >= 95 ? weakMoveIndices : mergedWeak,
  };
}

// Level curve: Level N starts at 150 * (N - 1)^1.35 XP
export function calculateLevelFromXp(xp: number): {
  level: number;
  currentLevelXp: number;
  nextLevelXp: number;
  progressPercent: number;
} {
  let level = 1;
  const xpForLevel = (lvl: number) => (lvl <= 1 ? 0 : Math.round(150 * Math.pow(lvl - 1, 1.35)));
  while (xp >= xpForLevel(level + 1) && level < 100) {
    level++;
  }
  const currentThreshold = xpForLevel(level);
  const nextThreshold = xpForLevel(level + 1);
  const span = Math.max(1, nextThreshold - currentThreshold);
  return {
    level,
    currentLevelXp: xp - currentThreshold,
    nextLevelXp: span,
    progressPercent: Math.min(100, Math.round(((xp - currentThreshold) / span) * 100)),
  };
}

export function calculateSessionXp(accuracy: number, totalMoves: number, mode: string): number {
  const modeMultiplier =
    mode === 'memorize'
      ? 1.4
      : mode === 'guess'
        ? 1.3
        : mode === 'spaced'
          ? 1.35
          : mode === 'spar'
            ? 1.25
            : 1.0;
  const base = Math.max(10, totalMoves * 12);
  const accuracyBonus = accuracy === 100 ? 40 : accuracy >= 80 ? 20 : 0;
  return Math.round(base * (0.4 + (accuracy / 100) * 0.6) * modeMultiplier + accuracyBonus);
}

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'first-blood',
    title: 'First Opening Drill',
    description: 'Complete your first interactive opening training session.',
    xpBonus: 50,
  },
  {
    id: 'flawless-line',
    title: 'Book Accuracy',
    description: 'Finish any training drill with 100% move accuracy.',
    xpBonus: 100,
  },
  {
    id: 'trap-hunter',
    title: 'Trap Tactician',
    description: 'Solve at least 2 opening trap challenges.',
    xpBonus: 90,
  },
  {
    id: 'repertoire-architect',
    title: 'Repertoire Architect',
    description: 'Save or build 3 opening lines in your personal repertoire.',
    xpBonus: 80,
  },
  {
    id: 'five-day-streak',
    title: 'Consistent Theorist',
    description: 'Maintain a 5-day study streak.',
    xpBonus: 150,
  },
];
