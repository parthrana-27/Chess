import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyMoveFromEval,
  summarizeGameReview,
  type ReviewedPly,
} from './gameReview';

test('classifyMoveFromEval detects best, inaccuracy, mistake, and blunder accurately', () => {
  const best = classifyMoveFromEval({
    mover: 'w',
    playedSan: 'Nf3',
    bestMoveSan: 'Nf3',
    beforeCp: 35,
    beforeMate: null,
    afterCp: 35,
    afterMate: null,
  });
  assert.equal(best.classification, 'best');
  assert.equal(best.cpLoss, 0);

  const inaccuracy = classifyMoveFromEval({
    mover: 'w',
    playedSan: 'a3',
    bestMoveSan: 'd4',
    beforeCp: 50,
    beforeMate: null,
    afterCp: -30,
    afterMate: null,
  });
  assert.equal(inaccuracy.classification, 'inaccuracy');
  assert.equal(inaccuracy.cpLoss, 80);

  const blackBlunder = classifyMoveFromEval({
    mover: 'b',
    playedSan: 'Kxf7',
    bestMoveSan: 'Be7',
    beforeCp: 40,
    beforeMate: null,
    afterCp: 420,
    afterMate: null,
  });
  assert.equal(blackBlunder.classification, 'blunder');
  assert.equal(blackBlunder.cpLoss, 380);

  const allowedMate = classifyMoveFromEval({
    mover: 'b',
    playedSan: 'g5',
    bestMoveSan: 'Nc6',
    beforeCp: 10,
    beforeMate: null,
    afterCp: 100000,
    afterMate: 1,
  });
  assert.equal(allowedMate.classification, 'blunder');
});

test('summarizeGameReview computes accuracy and biggest turning point', () => {
  const mkPly = (ply: number, mover: 'w' | 'b', cpLoss: number, cls: ReviewedPly['classification']): ReviewedPly => ({
    ply,
    moveNumber: Math.ceil(ply / 2),
    mover,
    san: 'e4',
    from: 'e2',
    to: 'e4',
    fenBefore: '',
    fenAfter: '',
    evalBeforeCp: 0,
    evalBeforeMate: null,
    evalAfterCp: 0,
    evalAfterMate: null,
    evalLabel: '0.00',
    chartPawns: 0,
    cpLoss,
    classification: cls,
    bestMoveSan: 'e4',
    bestMoveFrom: 'e2',
    bestMoveTo: 'e4',
    pv: ['e4'],
    summary: '0.00',
  });

  const summary = summarizeGameReview([
    mkPly(1, 'w', 0, 'best'),
    mkPly(2, 'b', 320, 'blunder'),
    mkPly(3, 'w', 20, 'good'),
    mkPly(4, 'b', 10, 'best'),
  ]);

  assert.ok(summary.white.accuracy > summary.black.accuracy);
  assert.equal(summary.white.best, 1);
  assert.equal(summary.white.good, 1);
  assert.equal(summary.black.blunder, 1);
  assert.equal(summary.biggestTurningPoint?.ply, 2);
});
