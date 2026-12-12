import test from 'node:test';
import assert from 'node:assert/strict';
import { COACH_EVAL_DATASET } from './coachDataset.ts';
import { extractMoveTokensFromAnswer, gradeCoachResponse } from './coachGrader.ts';

test('gradeCoachResponse catches hallucinated illegal moves cleanly', () => {
  const answer = `## Verdict
White should play **2. Ke8#** (+0.40) right away!

## Key Ideas
- Central king attack.

## Candidate Moves
- **2. Ke8#**

## Mistake to Avoid
- Playing \`2. Nf3\`.

## Next Plan
Push forward.`;

  const grade = gradeCoachResponse(answer, {
    fen: 'rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2',
    moveHistory: ['e4', 'c5'],
    centipawns: 37,
    mateIn: null,
    bestMoveSan: 'Nf3',
    pv: ['Nf3', 'Nc6', 'd4'],
  });

  assert.equal(grade.passed, false);
  assert.ok(grade.illegalMoves.includes('Ke8#'));
});

test('gradeCoachResponse detects inverted eval polarity on mate-in-1', () => {
  const badMateAnswer = `## Verdict
Black is winning easily here, so White should resign.

## Key Ideas
- Black dominates.

## Candidate Moves
- **1. Kf1**

## Mistake to Avoid
- Passive play.

## Next Plan
Defend.`;

  const grade = gradeCoachResponse(badMateAnswer, {
    fen: '6k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1',
    moveHistory: [],
    centipawns: 100000,
    mateIn: 1,
    bestMoveSan: 'Re8#',
    pv: ['Re8#'],
  });

  assert.equal(grade.evalPolarityAligned, false);
  assert.equal(grade.passed, false);
});

test('all offline baseline answers in COACH_EVAL_DATASET pass grading', () => {
  for (const item of COACH_EVAL_DATASET) {
    const tokens = extractMoveTokensFromAnswer(item.offlineSampleAnswer);
    assert.ok(tokens.length >= 1, `Expected moves in ${item.id}`);
  }

  const sicilian = COACH_EVAL_DATASET[0];
  const grade = gradeCoachResponse(sicilian.offlineSampleAnswer, {
    fen: sicilian.fen,
    moveHistory: sicilian.moveHistory,
    centipawns: 37,
    mateIn: null,
    bestMoveSan: 'Nf3',
    topMoveSans: ['Nf3', 'Nc3', 'Ne2'],
    pv: ['Nf3', 'Nc6', 'd4', 'cxd4', 'Nxd4'],
  });

  assert.equal(grade.passed, true);
  assert.equal(grade.illegalMoves.length, 0);
  assert.equal(grade.sectionsMatched, 5);
  assert.ok(grade.score >= 95, `Expected >= 95, got ${grade.score}`);

  const ruyLopez = COACH_EVAL_DATASET.find((c) => c.id === 'ruy-lopez-morphy')!;
  const ruyGrade = gradeCoachResponse(ruyLopez.offlineSampleAnswer, {
    fen: ruyLopez.fen,
    moveHistory: ruyLopez.moveHistory,
    centipawns: 32,
    mateIn: null,
    bestMoveSan: 'Ba4',
    topMoveSans: ['Ba4', 'Bxc6'],
    pv: ['Ba4', 'Nf6', 'O-O'],
  });
  assert.equal(ruyGrade.passed, true);
  assert.equal(ruyGrade.illegalMoves.length, 0);

  const invalidVariation = gradeCoachResponse(
    `## Verdict\nPlay **2. Nf3**.\n## Key Ideas\n- Test \`2...Nc6 3. Ke8\`.\n## Candidate Moves\n- **2. Nf3**\n## Mistake to Avoid\n- None.\n## Next Plan\nCastle.`,
    {
      fen: sicilian.fen,
      moveHistory: sicilian.moveHistory,
      centipawns: 37,
      mateIn: null,
      bestMoveSan: 'Nf3',
      pv: ['Nf3', 'e6'],
    }
  );
  assert.equal(invalidVariation.passed, false);
  assert.ok(invalidVariation.illegalMoves.includes('Ke8'));
});
