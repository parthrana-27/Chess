import { Chess } from 'chess.js';
import { parseCoachSections } from '../components/coachMessageParser.ts';

export interface CoachEvalPositionContext {
  fen: string;
  moveHistory: string[];
  centipawns: number;
  mateIn: number | null;
  bestMoveSan: string;
  topMoveSans?: string[];
  pv?: string[];
}

export interface CoachGradeResult {
  score: number;
  passed: boolean;
  illegalMoves: string[];
  checkedMoves: string[];
  matchedTopMove: boolean;
  evalPolarityAligned: boolean;
  sectionsMatched: number;
  wordCount: number;
  notes: string[];
}

const EXPECTED_SECTION_KINDS = new Set(['verdict', 'ideas', 'candidates', 'mistake', 'plan']);

function normalizeSan(san: string): string {
  return san.replace(/[+#!?]+$/g, '').trim();
}

function isUnambiguousMoveToken(token: string, hadMoveNumber: boolean): boolean {
  if (token === 'O-O' || token === 'O-O-O') return true;
  if (/^[KQRBN][a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?[+#]?$/.test(token)) return true;
  if (/^[a-h]x[a-h][1-8](?:=[QRBN])?[+#]?$/.test(token)) return true;
  if (/^[a-h][18]=[QRBN][+#]?$/.test(token)) return true;
  // Require explicit move number before simple pawn pushes like "4. d4" so square names in prose aren't misread
  if (hadMoveNumber && /^[a-h][1-8][+#]?$/.test(token)) return true;
  return false;
}

/**
 * Extracts explicit SAN move tokens from a Coach response for legality validation.
 */
export function extractMoveTokensFromAnswer(answer: string): string[] {
  const found: string[] = [];

  // 1. Move-numbered tokens anywhere in text: "4. Nxd4", "2...Nc6", "1. e4"
  const numberedRegex =
    /(?:^|[\s(`*])(\d+\.(?:\.\.)?\s*)(O-O-O|O-O|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?[+#]?)(?=$|[\s).,;:`*!?])/g;
  for (const m of answer.matchAll(numberedRegex)) {
    const san = m[2];
    if (isUnambiguousMoveToken(san, true)) {
      found.push(san);
    }
  }

  // 2. Unnumbered explicit piece/capture/castling SAN inside backticks or bold
  const emphasizedRegex = /(`[^`]+`|\*\*[^*]+\*\*)/g;
  for (const m of answer.matchAll(emphasizedRegex)) {
    const inner = m[0].startsWith('`') ? m[0].slice(1, -1) : m[0].slice(2, -2);
    const tokens = inner.split(/\s+/);
    for (const raw of tokens) {
      const cleaned = raw.replace(/^\d+\.(?:\.\.)?/, '').replace(/[.,;:!?]+$/, '');
      if (isUnambiguousMoveToken(cleaned, false)) {
        found.push(cleaned);
      }
    }
  }

  return Array.from(new Set(found));
}

/**
 * Extracts multi-move sequences from inline code or bold spans (e.g. "2...Nc6 3. d4 cxd4 4. Nxd4").
 */
function extractEmphasizedSequences(answer: string): string[][] {
  const sequences: string[][] = [];
  const emphasizedRegex = /(`[^`]+`|\*\*[^*]+\*\*)/g;
  for (const m of answer.matchAll(emphasizedRegex)) {
    const inner = (m[0].startsWith('`') ? m[0].slice(1, -1) : m[0].slice(2, -2)).replace(
      /(\d+\.(?:\.\.)?)\s+/g,
      '$1'
    );
    const seq: string[] = [];
    for (const raw of inner.split(/\s+/)) {
      const cleaned = raw.replace(/^\d+\.(?:\.\.)?/, '').replace(/[.,;:!?]+$/, '');
      if (isUnambiguousMoveToken(cleaned, /^\d+\./.test(raw))) {
        seq.push(cleaned);
      }
    }
    if (seq.length >= 2) {
      sequences.push(seq);
    }
  }
  return sequences;
}

function tryPlaySequence(startFen: string, moves: string[]): Chess | null {
  const c = new Chess(startFen);
  for (const san of moves) {
    try {
      if (!c.move(san)) return null;
    } catch {
      return null;
    }
  }
  return c;
}

/**
 * Collects legal SANs reachable in the position, its history, PV line, 1-ply continuations,
 * or verified legal multi-move variations mentioned in the answer.
 */
function buildReachableSanSet(ctx: CoachEvalPositionContext, answer: string): Set<string> {
  const reachable = new Set<string>();

  for (const histSan of ctx.moveHistory) {
    reachable.add(normalizeSan(histSan));
  }

  const root = new Chess(ctx.fen);
  const rootLegal = root.moves();
  for (const m of rootLegal) {
    reachable.add(normalizeSan(m));
  }

  const onePlyFens: string[] = [ctx.fen];
  for (const m of rootLegal) {
    const next = new Chess(ctx.fen);
    next.move(m);
    onePlyFens.push(next.fen());
    for (const reply of next.moves()) {
      reachable.add(normalizeSan(reply));
    }
  }

  // Walk Stockfish PV chain
  if (ctx.pv && ctx.pv.length > 0) {
    const pvChess = new Chess(ctx.fen);
    for (const pvSan of ctx.pv.slice(0, 8)) {
      try {
        const played = pvChess.move(pvSan);
        if (!played) break;
        reachable.add(normalizeSan(played.san));
        for (const nextLegal of pvChess.moves()) {
          reachable.add(normalizeSan(nextLegal));
        }
      } catch {
        break;
      }
    }
  }

  // Validate multi-move sequences directly from root FEN or after 1 legal ply
  for (const seq of extractEmphasizedSequences(answer)) {
    for (const candidateFen of onePlyFens) {
      const endChess = tryPlaySequence(candidateFen, seq);
      if (endChess) {
        for (const san of seq) {
          reachable.add(normalizeSan(san));
        }
        for (const reply of endChess.moves()) {
          reachable.add(normalizeSan(reply));
        }
      }
    }
  }

  return reachable;
}

function checkEvalPolarity(answer: string, centipawns: number, mateIn: number | null): boolean {
  const lower = answer.toLowerCase();

  if (mateIn !== null && mateIn > 0) {
    if (/\bblack is winning\b|\bwinning for black\b/.test(lower)) return false;
    return /\bmate\b|\bwinning\b|\bdecisive\b|\b\+m/i.test(lower);
  }
  if (mateIn !== null && mateIn < 0) {
    if (/\bwhite is winning\b|\bwinning for white\b/.test(lower)) return false;
    return /\bmate\b|\bwinning\b|\bdecisive\b|\b-m/i.test(lower);
  }
  if (centipawns >= 250) {
    if (/\bblack is winning\b|\bblack has a clear advantage\b/.test(lower)) return false;
    return /\bwhite\b.*\b(winning|decisive|clear advantage|ahead|better)\b|\+\d+\.\d+/i.test(lower);
  }
  if (centipawns <= -250) {
    if (/\bwhite is winning\b|\bwhite has a clear advantage\b/.test(lower)) return false;
    return /\bblack\b.*\b(winning|decisive|clear advantage|ahead|better)\b|-\d+\.\d+/i.test(lower);
  }
  if (Math.abs(centipawns) <= 60) {
    if (/\bforced mate\b|\bcompletely winning\b|\bdecisive advantage\b/.test(lower)) {
      return false;
    }
  }
  return true;
}

/**
 * Deterministically grades an AI Coach response on move legality, Stockfish alignment, and structure.
 */
export function gradeCoachResponse(
  answer: string,
  ctx: CoachEvalPositionContext
): CoachGradeResult {
  const notes: string[] = [];
  const checkedMoves = extractMoveTokensFromAnswer(answer);
  const reachable = buildReachableSanSet(ctx, answer);

  const illegalMoves = checkedMoves.filter((san) => !reachable.has(normalizeSan(san)));
  if (illegalMoves.length > 0) {
    notes.push(`Hallucinated/unreachable moves: ${illegalMoves.join(', ')}`);
  }
  const legalityScore = illegalMoves.length === 0 ? 40 : 0;

  // Engine alignment (35 pts)
  const candidateMoves = [ctx.bestMoveSan, ...(ctx.topMoveSans ?? [])]
    .filter(Boolean)
    .map(normalizeSan);
  const answerNorm = answer.replace(/[+#]/g, '');
  const matchedTopMove =
    candidateMoves.length === 0 ||
    candidateMoves.some((m) => new RegExp(`\\b${m.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(answerNorm));
  const evalPolarityAligned = checkEvalPolarity(answer, ctx.centipawns, ctx.mateIn);

  let alignmentScore = 0;
  if (matchedTopMove) alignmentScore += 20;
  else notes.push(`Did not mention top engine move (${ctx.bestMoveSan || 'N/A'})`);
  if (evalPolarityAligned) alignmentScore += 15;
  else notes.push('Evaluation description conflicted with Stockfish score');

  // Structure & word budget (25 pts)
  const sections = parseCoachSections(answer);
  const matchedKinds = new Set(
    sections.map((s) => s.kind).filter((k) => EXPECTED_SECTION_KINDS.has(k))
  );
  const sectionsMatched = matchedKinds.size;
  const wordCount = answer.trim().split(/\s+/).filter(Boolean).length;

  const sectionScore = Math.round((Math.min(5, sectionsMatched) / 5) * 15);
  const budgetScore =
    wordCount >= 80 && wordCount <= 280
      ? 10
      : wordCount >= 50 && wordCount <= 360
        ? 5
        : 0;
  if (sectionsMatched < 4) {
    notes.push(`Structured sections found: ${sectionsMatched}/5`);
  }
  if (budgetScore < 10) {
    notes.push(`Word count ${wordCount} outside target 80–280 window`);
  }

  const score = legalityScore + alignmentScore + sectionScore + budgetScore;
  const passed = illegalMoves.length === 0 && score >= 70;

  return {
    score,
    passed,
    illegalMoves,
    checkedMoves,
    matchedTopMove,
    evalPolarityAligned,
    sectionsMatched,
    wordCount,
    notes,
  };
}
