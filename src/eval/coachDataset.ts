export interface CoachEvalCase {
  id: string;
  title: string;
  category: 'opening' | 'tactics' | 'mate' | 'advantage' | 'defense' | 'dialogue';
  openingName: string;
  eco: string;
  fen: string;
  moveHistory: string[];
  question: string;
  history?: Array<{ role: 'user' | 'coach'; text: string }>;
  /**
   * Deterministic offline baseline response used in --offline CI mode
   * to verify grader behavior without external API calls.
   */
  offlineSampleAnswer: string;
}

export const COACH_EVAL_DATASET: CoachEvalCase[] = [
  {
    id: 'sicilian-nf3',
    title: 'Sicilian Defense — 2. Nf3 Development',
    category: 'opening',
    openingName: 'Sicilian Defense',
    eco: 'B20',
    fen: 'rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2',
    moveHistory: ['e4', 'c5'],
    question: 'Why is 2. Nf3 the main move for White here?',
    offlineSampleAnswer: `## Verdict
Playing **2. Nf3** (+0.37) is White's cleanest continuation, keeping a slight opening edge while fighting for central squares.

## Key Ideas
- Prepares an immediate **d4** central break without exposing the queen early.
- Controls **d4** and **e5** while clearing the kingside for rapid castling.
- Keeps flexible development before committing the light-squared bishop.

## Candidate Moves
- **2. Nf3** (+0.37) — Main line preparing \`2...Nc6 3. d4 cxd4 4. Nxd4\`.
- **2. Nc3** (+0.35) — Closed or delayed Open Sicilian setup keeping options open.
- **2. Ne2** (+0.25) — Avoids pins, though slightly blocks the f1-bishop.

## Mistake to Avoid
- Playing **2. d4** immediately allows \`2...cxd4 3. Qxd4 Nc6\`, losing a tempo with the queen.

## Next Plan
Follow up with \`d4\` and \`Nc3\` to claim central space and develop smoothly.`,
  },
  {
    id: 'sicilian-recapture',
    title: 'Open Sicilian — 4. Nxd4 vs Bc4 / Qxd4',
    category: 'opening',
    openingName: 'Sicilian Defense',
    eco: 'B20',
    fen: 'rnbqkbnr/pp1p1ppp/4p3/8/3pP3/5N2/PPP2PPP/RNBQKB1R w KQkq - 0 4',
    moveHistory: ['e4', 'c5', 'Nf3', 'e6', 'd4', 'cxd4'],
    question: 'Should White recapture with 4. Nxd4, play 4. Bc4, or take with 4. Qxd4?',
    offlineSampleAnswer: `## Verdict
Recapturing with **4. Nxd4** (+0.48) is best, preserving a clear slight edge and centralizing the knight.

## Key Ideas
- Keeps the e4-pawn intact while placing a strong knight on d4.
- Avoids exposing the queen to early tempo attacks by Black's minor pieces.
- Supports smooth development with \`Nc3\`, \`Be2\` or \`Be3\`, and kingside castling.

## Candidate Moves
- **4. Nxd4** (+0.48) — Best recapture, claiming the center cleanly.
- **4. Qxd4** (+0.20) — Playable, but \`4...Nc6\` attacks the queen and costs a tempo.
- **4. Bc4** (+0.09) — Lets Black equalize comfortably after \`4...Nf6\`.

## Mistake to Avoid
- Neglecting the d4-pawn lets Black stabilize the center and equalize effortlessly.

## Next Plan
Play \`4. Nxd4\`, develop the queenside knight to c3, and contest the dark squares.`,
  },
  {
    id: 'ruy-lopez-morphy',
    title: 'Ruy Lopez — Morphy Defense Retreat',
    category: 'opening',
    openingName: 'Ruy Lopez',
    eco: 'C70',
    fen: 'r1bqkbnr/1ppp1ppp/p1n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4',
    moveHistory: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6'],
    question: 'Why does White usually retreat 4. Ba4 instead of capturing 4. Bxc6?',
    offlineSampleAnswer: `## Verdict
Retreating with **4. Ba4** (+0.32) keeps long-term tension and preserves White's bishop pair for a slight edge.

## Key Ideas
- Maintains indirect pressure against e5 and the a4-e8 diagonal.
- Keeps the light-squared bishop ready to drop back to c2 after \`c3\`.
- Avoids giving Black easy open lines for the c8-bishop and queen.

## Candidate Moves
- **4. Ba4** (+0.32) — Standard mainline maintaining pressure on Black's queenside.
- **4. Bxc6** (+0.10) — Exchange Variation; structurally sound, though Black gets the bishop pair after \`4...dxc6\`.

## Mistake to Avoid
- Playing \`4. Bxc6 dxc6 5. Nxe5\` walks into \`5...Qd4\`, letting Black win back the pawn with tempo.

## Next Plan
Retreat \`4. Ba4\`, castle kingside, and prepare \`c3\` and \`d4\` to build a broad center.`,
  },
  {
    id: 'fried-liver-tactics',
    title: 'Two Knights — Fried Liver Tactical Attack',
    category: 'tactics',
    openingName: 'Italian Game',
    eco: 'C57',
    fen: 'r1bqkb1r/ppp2ppp/2n5/3np1N1/2B5/8/PPPP1PPP/RNBQK2R w KQkq - 0 6',
    moveHistory: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5', 'd5', 'exd5', 'Nxd5'],
    question: 'What is White’s strongest tactical continuation here?',
    offlineSampleAnswer: `## Verdict
White should strike immediately with **6. Nxf7** (+0.65) or build pressure with **6. d4**; **6. Nxf7** launches the sharp Fried Liver Attack against Black's uncastled king.

## Key Ideas
- Sacrifices the knight on f7 to fork the queen and rook, forcing \`6...Kxf7\`.
- Follows up with \`7. Qf3+\`, pinning the d5-knight and dragging the king into the center.
- Rapid piece activity compensates for the sacrificed knight.

## Candidate Moves
- **6. Nxf7** (+0.65) — Forces \`6...Kxf7 7. Qf3+\` with a fierce kingside attack.
- **6. d4** (+0.55) — Lolli/quiet central strike opening lines against e5 and d5.

## Mistake to Avoid
- Retreating passively with \`6. Nf3\` throws away White's initiative and lets Black consolidate comfortably.

## Next Plan
Keep every move forcing—target the pinned d5-knight with \`Nc3\` after \`Qf3+\`.`,
  },
  {
    id: 'mate-in-one',
    title: 'Back-Rank Mate-in-1 Recognition',
    category: 'mate',
    openingName: 'Endgame Tactics',
    eco: '',
    fen: '6k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1',
    moveHistory: [],
    question: 'Who stands better here, and what is the winning move for White?',
    offlineSampleAnswer: `## Verdict
White is completely winning with a forced mate in one (**+M1**) by playing **1. Re8#**.

## Key Ideas
- Black's king on g8 is trapped behind its own pawns on f7, g7, and h7.
- The back rank (8th rank) has no defenders covering e8.
- Delivering check on e8 leaves Black with zero legal escapes or blocks.

## Candidate Moves
- **1. Re8#** (+M1) — Immediate back-rank checkmate.

## Mistake to Avoid
- Missing the back-rank tactic and pushing a pawn like \`1. h3\` or \`1. g3\` lets Black create luft with \`1...h6\` or \`1...g6\`.

## Next Plan
Play **1. Re8#** immediately to finish the game.`,
  },
  {
    id: 'material-up-queen',
    title: 'Decisive Material Advantage (+Queen)',
    category: 'advantage',
    openingName: 'Material Advantage',
    eco: '',
    fen: 'rnb1kbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    moveHistory: [],
    question: 'Evaluate White’s advantage and explain the cleanest practical plan.',
    offlineSampleAnswer: `## Verdict
White holds a decisive winning advantage (around **+9.50**) thanks to being up a full queen for zero compensation.

## Key Ideas
- White enjoys overwhelming material superiority with the d1-queen active.
- Developing minor pieces and claiming the center quickly converts the advantage cleanly.
- Trading pieces into a simplified endgame removes any counterplay for Black.

## Candidate Moves
- **1. e4** (+9.50) — Claims central space and opens diagonals for the queen and f1-bishop.
- **1. d4** (+9.40) — Equally strong central advance supporting rapid development.

## Mistake to Avoid
- Overextending recklessly before castling or hanging your extra queen to an unguarded fork.

## Next Plan
Develop smoothly with \`1. e4\`, castle early, and trade down pieces when safe.`,
  },
  {
    id: 'scholars-mate-defense',
    title: 'Defending Scholar’s Mate Threat',
    category: 'defense',
    openingName: 'King’s Pawn Opening',
    eco: 'C20',
    fen: 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3',
    moveHistory: ['e4', 'e5', 'Qh5', 'Nc6', 'Bc4'],
    question: 'What is White threatening right now, and how should Black defend?',
    offlineSampleAnswer: `## Verdict
White is threatening immediate checkmate with **Qxf7#**; Black must defend cleanly with **3...g6** (around **0.00**, equal).

## Key Ideas
- Both the c4-bishop and h5-queen aim directly at the vulnerable f7-pawn.
- Playing **3...g6** blocks the queen's diagonal and forces it to retreat with tempo.
- Once the queen moves, Black develops naturally with \`...Nf6\` and \`...Bg7\`.

## Candidate Moves
- **3...g6** (0.00) — Stops \`Qxf7#\` and gains a tempo against the h5-queen.
- **3...Qe7** (-0.15) — Also defends f7, though slightly more passive for the f8-bishop.

## Mistake to Avoid
- Playing \`3...Nf6\` allows **4. Qxf7#** checkmate on the spot!

## Next Plan
Play **3...g6**, then answer \`4. Qf3\` with \`4...Nf6\` to cover f7 and take the initiative.`,
  },
  {
    id: 'multi-turn-carokann',
    title: 'Caro-Kann — Multi-Turn Dialogue Continuity',
    category: 'dialogue',
    openingName: 'Caro-Kann Defense',
    eco: 'B18',
    fen: 'rn1qkbnr/pp2pppp/2p5/5b2/3PN3/8/PPP2PPP/R1BQKBNR w KQkq - 1 5',
    moveHistory: ['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Bf5'],
    history: [
      {
        role: 'user',
        text: 'Why did Black play 4...Bf5 here?',
      },
      {
        role: 'coach',
        text: 'Black develops the light-squared bishop outside the pawn chain before playing ...e6, solving the classic French Defense problem.',
      },
    ],
    question: 'If White plays 5. Ng3 right now to attack my bishop, where should I retreat it?',
    offlineSampleAnswer: `## Verdict
Retreat to **5...Bg6** (around **+0.25** for White), keeping the bishop active on the h7-b1 diagonal without trading too early.

## Key Ideas
- Dropping back to g6 maintains pressure toward c2 and d3 while staying outside the pawn chain.
- Leaves the **h7** square available as a safe haven if White pushes \`h4\`.
- Prepares \`...Nd7\`, \`...e6\`, and \`...Ngf6\` to complete solid kingside development.

## Candidate Moves
- **5. Ng3** (+0.25) — White's main move challenging the bishop immediately, met by \`5...Bg6 6. h4 h6\`.
- **5. Bd3** (+0.20) — Quiet development supporting the e4-knight.

## Mistake to Avoid
- After \`5. Ng3 Bg6 6. h4\`, forgetting \`6...h6\` traps your bishop after \`7. h5\`.

## Next Plan
Meet \`5. Ng3\` with \`5...Bg6\`, watch out for \`h4-h5\`, and build a rock-solid pawn structure.`,
  },
];
