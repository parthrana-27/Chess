import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { OPENINGS } from './openings';
import { OPENING_TRAPS } from './traps';
import type { MoveNode } from './types';

function validateTree(chess: Chess, nodes: MoveNode[], openingName: string) {
  for (const node of nodes) {
    const move = chess.move(node.san);
    assert.ok(move, `Illegal move "${node.san}" in ${openingName} (node ${node.id}) from FEN ${chess.fen()}`);
    if (node.children && node.children.length > 0) {
      validateTree(chess, node.children, openingName);
    }
    chess.undo();
  }
}

test('all 15 requested chess openings exist with valid starting moves and branching trees', () => {
  assert.equal(OPENINGS.length, 15);
  for (const opening of OPENINGS) {
    const startingChess = new Chess();
    for (const san of opening.startingMoves) {
      const m = startingChess.move(san);
      assert.ok(m, `Illegal starting move "${san}" in ${opening.name}`);
    }
    const treeChess = new Chess();
    validateTree(treeChess, opening.tree, opening.name);
  }
});

test('all opening trap sequences are 100% legal chess moves', () => {
  assert.ok(OPENING_TRAPS.length >= 6);
  for (const trap of OPENING_TRAPS) {
    const chess = new Chess();
    for (const step of trap.steps) {
      const m = chess.move(step.san);
      assert.ok(m, `Illegal trap move "${step.san}" in ${trap.name}`);
    }
    assert.ok(trap.steps.some((s) => s.isPlayerMove), `Trap ${trap.name} must have interactive player moves`);
  }
});
