import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractPlayableSan,
  parseCoachSections,
  parseInlineSegments,
} from './coachMessageParser';

test('parseCoachSections structures headings, bullets, and takeaways', () => {
  const sample = `## Verdict
Recapturing with **4. Nxd4** (+0.57) keeps White's center intact.

## Key Ideas
- Keeps the e4-pawn supported.
- Centralizes the knight cleanly.

## Mistake to Avoid
- Playing 4. Bc4 (+0.09) lets Black equalize with 4...Nf6.

## Next Plan
Castle kingside and develop with Nc3.`;

  const sections = parseCoachSections(sample);
  assert.equal(sections.length, 4);
  assert.equal(sections[0].kind, 'verdict');
  assert.equal(sections[1].kind, 'ideas');
  assert.equal(sections[1].blocks[0].type, 'bullets');
  if (sections[1].blocks[0].type === 'bullets') {
    assert.equal(sections[1].blocks[0].items.length, 2);
  }
  assert.equal(sections[2].kind, 'mistake');
  assert.equal(sections[3].kind, 'plan');
});

test('parseInlineSegments extracts bold, inline code, and eval pills', () => {
  const segments = parseInlineSegments('Play **4. Nxd4** (+0.57) before `Nc3 a6`.');
  assert.deepEqual(segments, [
    { type: 'text', text: 'Play ' },
    { type: 'bold', text: '4. Nxd4' },
    { type: 'text', text: ' ' },
    { type: 'eval', text: '+0.57' },
    { type: 'text', text: ' before ' },
    { type: 'code', text: 'Nc3 a6' },
    { type: 'text', text: '.' },
  ]);
});

test('extractPlayableSan strips move numbers and rejects multi-move lines', () => {
  assert.equal(extractPlayableSan('4. Nxd4'), 'Nxd4');
  assert.equal(extractPlayableSan('4...Nc6'), 'Nc6');
  assert.equal(extractPlayableSan('O-O'), 'O-O');
  assert.equal(extractPlayableSan('Bc4 Nf6 Qxd4'), null);
});
