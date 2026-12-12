import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import {
  analyzePosition,
  calculateLevelFromXp,
  calculateSessionXp,
  formatMovesToPgn,
  parsePgnMoves,
  updateSpacedRepetition,
} from './evaluator';
import { formatEvalScore } from '../lib/utils';

test('chess.js rules handle castling, en passant, promotion, checkmate, and stalemate', () => {
  // Castling
  const castleGame = new Chess('r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1');
  assert.ok(castleGame.move('O-O'));

  // En passant
  const epGame = new Chess('rnbqkbnr/ppp1pppp/8/3pP3/8/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 3');
  const epMove = epGame.move({ from: 'e5', to: 'd6' });
  assert.ok(epMove);
  assert.equal(epMove.captured, 'p');

  // Promotion
  const promoGame = new Chess('4k3/P7/8/8/8/8/8/4K3 w - - 0 1');
  const promoMove = promoGame.move({ from: 'a7', to: 'a8', promotion: 'q' });
  assert.ok(promoMove);
  assert.equal(promoMove.promotion, 'q');

  // Checkmate (Fool's Mate)
  const mateGame = new Chess();
  mateGame.move('f3');
  mateGame.move('e5');
  mateGame.move('g4');
  mateGame.move('Qh4');
  assert.equal(mateGame.isCheckmate(), true);

  // Stalemate
  const staleGame = new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
  assert.equal(staleGame.isStalemate(), true);
});

test('engine detects mate-in-1 and evaluates material advantage accurately', () => {
  const mateInOne = analyzePosition('6k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1', 2);
  assert.equal(mateInOne.bestMoveSan, 'Re8#');
  assert.equal(mateInOne.mateIn, 1);

  const upQueen = analyzePosition('rnb1kbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 2);
  assert.ok(upQueen.centipawns > 700, `Expected White up a queen to score > 700cp, got ${upQueen.centipawns}`);
});

test('PGN parser handles valid PGN, raw SAN moves, and rejects illegal moves', () => {
  const valid = parsePgnMoves('1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4');
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.deepEqual(valid.moves, ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4']);
    assert.equal(formatMovesToPgn(valid.moves), '1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4');
  }

  const invalid = parsePgnMoves('1. e4 e5 2. Ke8');
  assert.equal(invalid.ok, false);
});

test('SM-2 spaced repetition and XP leveling compute valid progression', () => {
  const first = updateSpacedRepetition(undefined, 'sicilian-defense', 8, 8, [], '2026-12-08');
  assert.equal(first.intervalDays, 1);
  assert.equal(first.nextReviewDate, '2026-12-09');

  const second = updateSpacedRepetition(first, 'sicilian-defense', 8, 8, [], '2026-12-09');
  assert.equal(second.intervalDays, 3);
  assert.ok(second.masteryPercent >= 85);

  const xp = calculateSessionXp(100, 6, 'memorize');
  assert.ok(xp > 100);

  const lvl = calculateLevelFromXp(450);
  assert.ok(lvl.level >= 2);
  assert.ok(lvl.progressPercent >= 0 && lvl.progressPercent <= 100);
});

test('formatEvalScore signs delivered checkmate (mateIn === 0) from White perspective', () => {
  const opera = new Chess();
  opera.loadPgn(
    '1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8#'
  );
  assert.equal(opera.isCheckmate(), true);

  const evalRes = analyzePosition(opera.fen(), 2);
  assert.equal(evalRes.mateIn, 0);
  assert.equal(evalRes.centipawns, 100000);
  assert.equal(formatEvalScore(evalRes.centipawns, evalRes.mateIn), '+M0');
  assert.equal(formatEvalScore(-100000, 0), '-M0');
});
