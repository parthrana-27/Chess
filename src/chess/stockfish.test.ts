import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildStockfishEvaluation,
  convertUciPvToSan,
  formatEvaluationSummary,
  parseStockfishInfoLine,
  type ParsedUciInfo,
} from './stockfish';

test('parseStockfishInfoLine normalizes centipawn scores to White perspective', () => {
  // White to move: +45 cp stays +45 cp
  const whiteFen = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1';
  const startFen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

  const whiteInfo = parseStockfishInfoLine(
    'info depth 12 seldepth 16 multipv 1 score cp 45 nodes 12000 pv e2e4 e7e5 g1f3',
    startFen
  );
  assert.ok(whiteInfo);
  assert.equal(whiteInfo.centipawns, 45);
  assert.equal(whiteInfo.mateIn, null);
  assert.equal(whiteInfo.depth, 12);
  assert.equal(whiteInfo.multipv, 1);

  // Black to move: +80 cp for Black means -80 cp from White's perspective
  const blackInfo = parseStockfishInfoLine(
    'info depth 10 seldepth 14 multipv 2 score cp 80 nodes 9000 pv c7c5 g1f3',
    whiteFen
  );
  assert.ok(blackInfo);
  assert.equal(blackInfo.centipawns, -80);
  assert.equal(blackInfo.multipv, 2);
});

test('parseStockfishInfoLine ignores upperbound/lowerbound and handles mate scores', () => {
  const blackToMoveMateFen = '6k1/5ppp/8/8/8/8/5PPP/4q1K1 b - - 0 1';
  const bound = parseStockfishInfoLine(
    'info depth 8 score cp 120 upperbound nodes 500 pv g8h7',
    blackToMoveMateFen
  );
  assert.equal(bound, null);

  const whiteToMoveMateFen = '6k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1';
  const mateInfo = parseStockfishInfoLine(
    'info depth 14 seldepth 2 multipv 1 score mate 1 nodes 100 pv e1e8',
    whiteToMoveMateFen
  );
  assert.ok(mateInfo);
  assert.equal(mateInfo.mateIn, 1);
  assert.ok(mateInfo.centipawns > 90000);
});

test('convertUciPvToSan converts castling and promotion moves accurately', () => {
  const castleFen = 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4';
  const castlePv = convertUciPvToSan(castleFen, ['e1g1', 'd7d6', 'c2c3']);
  assert.deepEqual(castlePv.pvSan, ['O-O', 'd6', 'c3']);
  assert.equal(castlePv.firstMoveFrom, 'e1');
  assert.equal(castlePv.firstMoveTo, 'g1');

  const promoFen = '4k3/P7/8/8/8/8/8/4K3 w - - 0 1';
  const promoPv = convertUciPvToSan(promoFen, ['a7a8q', 'e8d7']);
  assert.deepEqual(promoPv.pvSan, ['a8=Q+', 'Kd7']);
});

test('buildStockfishEvaluation aggregates sorted MultiPV candidate lines', () => {
  const fen = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
  const map = new Map<number, ParsedUciInfo>();
  map.set(2, {
    depth: 12,
    multipv: 2,
    centipawns: 22,
    mateIn: null,
    pvUci: ['e7e5', 'g1f3', 'b8c6'],
  });
  map.set(1, {
    depth: 12,
    multipv: 1,
    centipawns: 15,
    mateIn: null,
    pvUci: ['c7c5', 'g1f3', 'd7d6'],
  });

  const evalResult = buildStockfishEvaluation(fen, map, 12);
  assert.equal(evalResult.engine, 'Stockfish 19');
  assert.equal(evalResult.bestMoveSan, 'c5');
  assert.equal(evalResult.bestMoveFrom, 'c7');
  assert.equal(evalResult.bestMoveTo, 'c5');
  assert.deepEqual(evalResult.pv, ['c5', 'Nf3', 'd6']);
  assert.equal(evalResult.topLines.length, 2);
  assert.equal(evalResult.topLines[0].multipv, 1);
  assert.equal(evalResult.topLines[1].multipv, 2);
  assert.equal(evalResult.topLines[1].bestMoveSan, 'e5');
});

test('formatEvaluationSummary handles delivered checkmate (mateIn === 0) for White and Black', () => {
  assert.equal(formatEvaluationSummary(100000, 0), '+M0 (White wins by checkmate)');
  assert.equal(formatEvaluationSummary(-100000, 0), '-M0 (Black wins by checkmate)');
  assert.equal(formatEvaluationSummary(99999, 1), '+M1 (White has forced mate)');
  assert.equal(formatEvaluationSummary(-99999, -1), '-M1 (Black has forced mate)');
});
