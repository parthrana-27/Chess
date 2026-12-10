import type { OpeningData, MoveNode } from './types';

function line(
  prefix: string,
  steps: Array<{
    san: string;
    explanation: string;
    tag?: string;
    arrows?: MoveNode['arrows'];
    highlights?: string[];
    branches?: MoveNode[];
  }>
): MoveNode[] {
  if (steps.length === 0) return [];
  let tail: MoveNode[] = [];
  for (let i = steps.length - 1; i >= 0; i--) {
    const step = steps[i];
    const node: MoveNode = {
      id: `${prefix}-${i}`,
      san: step.san,
      explanation: step.explanation,
      tag: step.tag,
      arrows: step.arrows,
      highlights: step.highlights,
      children: tail.length > 0 ? tail : undefined,
    };
    tail = step.branches && step.branches.length > 0 ? [node, ...step.branches] : [node];
  }
  return tail;
}

export const OPENINGS: OpeningData[] = [
  {
    id: 'sicilian-defense',
    name: 'Sicilian Defense',
    eco: 'B20',
    family: '1.e4',
    color: 'black',
    difficulty: 'Advanced',
    style: 'Aggressive',
    startingMoves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6'],
    tagline: 'Asymmetrical counterattacking weapon fighting for the win with Black.',
    overview:
      'The Sicilian Defense (1.e4 c5) is the sharpest and highest-scoring response to 1.e4 at every level of master chess. Instead of mirroring White in the center, Black stakes an asymmetrical claim to d4 and trades a wing c-pawn for White’s central d-pawn.',
    history:
      'First recorded by Italian master Pietro Carrera in 1617 and championed in modern chess by Mikhail Tal, Bobby Fischer, and Garry Kasparov, the Sicilian became the centerpiece of dynamic counterattacking theory.',
    objectives: [
      'Exchange the c5 flank pawn for White’s central d4 pawn to earn a 2-to-1 central pawn majority.',
      'Generate queenside counterplay along the half-open c-file with ...Rc8 and ...b5.',
      'Neutralize White’s kingside initiative before striking back with ...d5 or ...e5.',
    ],
    strengths: [
      'Unbalanced pawn structures maximize winning chances for Black.',
      'Half-open c-file provides natural rook activity and tactical targets on c2/c3.',
      'Rich strategic variety from Najdorf and Dragon to Classical and Sveshnikov.',
    ],
    weaknesses: [
      'Requires precise move-order knowledge to survive early kingside attacks.',
      'White often gains a lead in development and open diagonals toward Black’s king.',
    ],
    recommendedLevel: '1200 – 2600+ Elo',
    recommendedContinuation: '6.Be3 e5 7.Nb3 Be6 8.f3 Be7 9.Qd2 O-O 10.O-O-O Nbd7',
    commonMistakes: [
      {
        title: 'Premature ...e5 before ...Nf6 in the Najdorf',
        badMove: '5...e5?',
        punishment: '6.Bb5+!',
        explanation:
          'Allowing Bb5+ disrupts Black’s coordination and surrenders the crucial d5 outpost without counterplay against e4.',
      },
      {
        title: 'Neglecting central tension on d5',
        badMove: '6.Be2 e6 7.O-O Nc6 8.Be3 a6?!',
        punishment: '9.f4!',
        explanation:
          'Slow play lets White launch f4–f5 or e5 before Black completes kingside development.',
      },
    ],
    tree: line('sicilian-main', [
      {
        san: 'e4',
        explanation: 'White occupies the center and opens diagonals for the queen and f1-bishop.',
        arrows: [{ from: 'e2', to: 'e4', color: 'emerald' }],
        highlights: ['d5', 'f5'],
      },
      {
        san: 'c5',
        tag: 'Sicilian Defense',
        explanation: 'Black immediately fights for d4 asymmetrically, steering away from symmetrical draws.',
        arrows: [{ from: 'c7', to: 'c5', color: 'violet' }],
        highlights: ['d4'],
      },
      {
        san: 'Nf3',
        explanation: 'Develops the kingside knight toward the center and prepares d2–d4.',
        arrows: [{ from: 'g1', to: 'f3', color: 'emerald' }],
        branches: line('sicilian-closed', [
          {
            san: 'Nc3',
            tag: 'Closed Sicilian',
            explanation: 'White avoids the open theoretical battle, aiming for g3, Bg2, and a slow kingside pawn storm.',
            arrows: [{ from: 'b1', to: 'c3', color: 'cyan' }],
          },
          {
            san: 'Nc6',
            explanation: 'Black controls d4 and prepares a kingside fianchetto with ...g6 and ...Bg7.',
          },
          {
            san: 'g3',
            explanation: 'Prepares to fianchetto the light-squared bishop on the long a8–h1 diagonal.',
          },
          {
            san: 'g6',
            explanation: 'Mirrors the fianchetto, establishing intense pressure on d4 and the queenside.',
          },
        ]),
      },
      {
        san: 'd6',
        explanation: 'Controls e5 and keeps White’s e-pawn restrained while freeing the c8-bishop.',
        highlights: ['e5'],
      },
      {
        san: 'd4',
        tag: 'Open Sicilian',
        explanation: 'White blasts open the center to maximize piece activity and development lead.',
        arrows: [{ from: 'd2', to: 'd4', color: 'emerald' }],
      },
      {
        san: 'cxd4',
        explanation: 'Black happily trades a flank pawn for White’s central d-pawn, opening the c-file.',
        highlights: ['c8', 'c2'],
      },
      {
        san: 'Nxd4',
        explanation: 'White centralizes the knight on an active square.',
      },
      {
        san: 'Nf6',
        explanation: 'Develops with tempo by attacking the undefended e4-pawn.',
        arrows: [{ from: 'f6', to: 'e4', color: 'rose' }],
      },
      {
        san: 'Nc3',
        explanation: 'Defends e4 cleanly while developing the queenside knight.',
      },
      {
        san: 'a6',
        tag: 'Najdorf Variation',
        explanation: 'The signature Najdorf move: denies b5 to White’s minor pieces and prepares ...e5 and ...b5.',
        highlights: ['b5', 'e5'],
        arrows: [{ from: 'a7', to: 'a6', color: 'violet' }],
        branches: line('sicilian-dragon', [
          {
            san: 'g6',
            tag: 'Dragon Variation',
            explanation: 'Black fianchettoes the dark-squared bishop to g7 to breathe fire down the long diagonal.',
            arrows: [{ from: 'f8', to: 'g7', color: 'cyan' }],
          },
          {
            san: 'Be3',
            explanation: 'Begins the Yugoslav Attack setup: f3, Qd2, O-O-O, and h4–h5.',
          },
          {
            san: 'Bg7',
            explanation: 'Completes the Dragon bishop placement targeting b2 and d4.',
          },
        ]),
      },
      {
        san: 'Be3',
        tag: 'English Attack',
        explanation: 'Overprotects d4 and prepares f3, Qd2, and O-O-O for a fierce opposite-side castling race.',
      },
      {
        san: 'e5',
        explanation: 'Gains space in the center and kicks the d4-knight, accepting a slight hole on d5 for active piece play.',
        arrows: [{ from: 'e7', to: 'e5', color: 'violet' }],
        highlights: ['d5', 'd4'],
      },
    ]),
  },
  {
    id: 'italian-game',
    name: 'Italian Game',
    eco: 'C50',
    family: '1.e4',
    color: 'white',
    difficulty: 'Beginner',
    style: 'Tactical',
    startingMoves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd3', 'd6'],
    tagline: 'Classical rapid development targeting the vulnerable f7 square.',
    overview:
      'The Italian Game (1.e4 e5 2.Nf3 Nc6 3.Bc4) embodies classic opening principles: central control, swift minor-piece development, immediate kingside castling, and direct pressure along the a2–g8 diagonal onto f7.',
    history:
      'Analyzed in the Göttingen manuscript (1490) and perfected by 16th-century Italian masters Damiano and Greco, the Italian remains a tournament staple from club players to Magnus Carlsen.',
    objectives: [
      'Develop knights and bishops rapidly and castle early.',
      'Build a strong central pawn duo with c3 and d4 (or slow positional pressure via d3).',
      'Exploit tactical weaknesses on f7 and open central files.',
    ],
    strengths: [
      'Easy to learn with crystal-clear classical plans.',
      'Offers both calm positional battles (Giuoco Pianissimo) and explosive gambits (Evans Gambit).',
      'Teaches fundamental chess principles naturally.',
    ],
    weaknesses: [
      'Black has solid equalizing resources if White plays passively.',
      'The c4-bishop can become a target for ...Na5 or ...d5 counterstrikes.',
    ],
    recommendedLevel: '600 – 2400+ Elo',
    recommendedContinuation: '6.O-O a6 7.a4 O-O 8.Re1 Ba7 9.h3 h6 10.Nbd2',
    commonMistakes: [
      {
        title: 'Falling for the Blackburne Shilling Trap',
        badMove: '3...Nd4 4.Nxe5??',
        punishment: '4...Qg5!',
        explanation:
          'Grabbing the seemingly free e5-pawn walks into ...Qg5 attacking both g2 and the knight on e5.',
      },
      {
        title: 'Ignoring ...Nxe4 tactics',
        badMove: '3...Nf6 4.Nc3?!',
        punishment: '4...Nxe4 5.Nxe4 d5',
        explanation:
          'The center fork trick lets Black liquidate the center immediately with comfortable equality.',
      },
    ],
    tree: line('italian-main', [
      {
        san: 'e4',
        explanation: 'Claims the center and opens lines for development.',
        arrows: [{ from: 'e2', to: 'e4', color: 'emerald' }],
      },
      {
        san: 'e5',
        explanation: 'Black meets White head-on in the center.',
      },
      {
        san: 'Nf3',
        explanation: 'Develops with an immediate threat on the e5-pawn.',
        arrows: [{ from: 'f3', to: 'e5', color: 'emerald' }],
      },
      {
        san: 'Nc6',
        explanation: 'Defends e5 while developing a piece toward the center.',
      },
      {
        san: 'Bc4',
        tag: 'Italian Game',
        explanation: 'Aims straight at Black’s weakest starting point, f7, while clearing the path to castle.',
        arrows: [{ from: 'c4', to: 'f7', color: 'emerald' }],
        highlights: ['f7'],
      },
      {
        san: 'Bc5',
        tag: 'Giuoco Piano',
        explanation: 'Black develops actively on the parallel diagonal, eyeing f2 and preparing ...Nf6.',
        branches: line('italian-twoknights', [
          {
            san: 'Nf6',
            tag: 'Two Knights Defense',
            explanation: 'Black counterattacks e4 immediately, inviting sharp tactical lines such as 4.Ng5.',
            arrows: [{ from: 'f6', to: 'e4', color: 'rose' }],
          },
          {
            san: 'Ng5',
            tag: 'Knight Attack',
            explanation: 'Double-attacks f7! Black must answer dynamically with 4...d5.',
            arrows: [{ from: 'g5', to: 'f7', color: 'amber' }],
          },
          {
            san: 'd5',
            explanation: 'Blocks the bishop’s diagonal and opens lines for Black’s pieces.',
          },
          {
            san: 'exd5',
            explanation: 'White captures the central pawn, forcing Black to choose between ...Na5 and the risky ...Nxd5.',
          },
          {
            san: 'Na5',
            explanation: 'The soundest master response: harasses the c4-bishop and fights for active compensation.',
          },
        ]),
      },
      {
        san: 'c3',
        explanation: 'Prepares a central d2–d4 push and creates a safe retreat square on b3/c2 for the bishop.',
        highlights: ['d4'],
        branches: line('italian-evans', [
          {
            san: 'b4',
            tag: 'Evans Gambit',
            explanation: 'Sacrifices a wing pawn to deflect the c5-bishop and seize the center with c3 and d4 in record time.',
            arrows: [{ from: 'b2', to: 'b4', color: 'amber' }],
          },
          {
            san: 'Bxb4',
            explanation: 'Black accepts the gambit pawn, though White gains rapid tempi.',
          },
          {
            san: 'c3',
            explanation: 'Attacks the bishop with gain of tempo and prepares d4.',
          },
          {
            san: 'Ba5',
            explanation: 'Maintains pressure along the a5–e1 diagonal.',
          },
          {
            san: 'd4',
            explanation: 'Strikes the center immediately, unleashing a fierce initiative.',
          },
        ]),
      },
      {
        san: 'Nf6',
        explanation: 'Develops the knight with an attack on e4.',
      },
      {
        san: 'd3',
        tag: 'Giuoco Pianissimo',
        explanation: 'Solidly defends e4 and prepares O-O, Nbd2–f1–g3 maneuvering, and a timely d4 break.',
      },
      {
        san: 'd6',
        explanation: 'Reinforces e5 and opens the c8-bishop’s diagonal.',
      },
    ]),
  },
  {
    id: 'ruy-lopez',
    name: 'Ruy Lopez',
    eco: 'C60',
    family: '1.e4',
    color: 'white',
    difficulty: 'Intermediate',
    style: 'Positional',
    startingMoves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7'],
    tagline: 'The Spanish Torture—long-term strategic pressure on Black’s center.',
    overview:
      'Named after 16th-century Spanish priest Ruy López de Segura, 3.Bb5 pressures the c6-knight defending e5, aiming for deep, lasting positional superiority and central space.',
    history:
      'Played in virtually every World Chess Championship match since Steinitz vs. Zukertort (1886), the Ruy Lopez is the ultimate test of strategic mastery.',
    objectives: [
      'Maintain latent pressure on e5 and c6 while castling immediately.',
      'Build an ideal center with Re1, c3, and d4.',
      'Execute the classic Nb1–d2–f1–g3 knight maneuver toward the kingside.',
    ],
    strengths: [
      'Produces enduring positional pressure that is hard for Black to shake off.',
      'Safe king position and harmonious piece coordination.',
      'Rich strategic battles suited for long-term improvement.',
    ],
    weaknesses: [
      'Extensive theory across the Morphy, Berlin, and Marshall variations.',
      'Requires patience; tactical knockouts rarely appear before move 15.',
    ],
    recommendedLevel: '1000 – 2700+ Elo',
    recommendedContinuation: '6.Re1 b5 7.Bb3 d6 8.c3 O-O 9.h3 Na5 10.Bc2 c5 11.d4',
    commonMistakes: [
      {
        title: 'Winning the e5 pawn too early',
        badMove: '4.Bxc6 dxc6 5.Nxe5?!',
        punishment: '5...Qd4!',
        explanation:
          'Black immediately forks the e5-knight and e4-pawn with ...Qd4, recovering the pawn with the bishop pair.',
      },
      {
        title: 'Allowing Noah’s Ark Trap',
        badMove: '6.d4 b5 7.Bb3 Nxd4 8.Nxd4 exd4 9.Qxd4??',
        punishment: '9...c5 10.Qd5 Be6 11.Qc6+ Bd7 12.Qd5 c4',
        explanation:
          'Capturing on d4 allows ...c5 and ...c4 to trap White’s light-squared bishop on b3.',
      },
    ],
    tree: line('ruy-main', [
      { san: 'e4', explanation: 'Stakes out central territory.' },
      { san: 'e5', explanation: 'Black claims an equal share of the center.' },
      { san: 'Nf3', explanation: 'Attacks e5 and develops smoothly.' },
      { san: 'Nc6', explanation: 'Defends e5 with a natural developing move.' },
      {
        san: 'Bb5',
        tag: 'Ruy Lopez',
        explanation: 'Pressures the defender of e5 and clears the way for O-O.',
        arrows: [{ from: 'b5', to: 'c6', color: 'emerald' }],
        highlights: ['c6', 'e5'],
      },
      {
        san: 'a6',
        tag: 'Morphy Defense',
        explanation: 'Puts the question to the bishop immediately, gaining the option of ...b5 later.',
        branches: line('ruy-berlin', [
          {
            san: 'Nf6',
            tag: 'Berlin Defense',
            explanation: 'Vladimir Kramnik’s famous wall: counterattacks e4 and invites the Berlin Endgame.',
          },
          {
            san: 'O-O',
            explanation: 'White ignores e4 temporarily, ready to meet ...Nxe4 with Re1 or d4.',
          },
          {
            san: 'Nxe4',
            explanation: 'Captures the central pawn; White now strikes the center with d4.',
          },
          {
            san: 'd4',
            explanation: 'Opens lines against the uncastled Black king.',
          },
        ]),
      },
      {
        san: 'Ba4',
        explanation: 'Preserves the prized Spanish bishop along the a4–e8 diagonal.',
        arrows: [{ from: 'b5', to: 'a4', color: 'cyan' }],
      },
      {
        san: 'Nf6',
        explanation: 'Develops with pressure against e4.',
      },
      {
        san: 'O-O',
        explanation: 'Tucks the king away safely and prepares Re1 to defend e4.',
      },
      {
        san: 'Be7',
        tag: 'Closed Ruy Lopez',
        explanation: 'Solid development preparing ...O-O and ...b5.',
      },
      {
        san: 'Re1',
        explanation: 'Defends e4 and now genuinely threatens Bxc6 followed by Nxe5.',
      },
      {
        san: 'b5',
        explanation: 'Drives the bishop back to b3 while seizing queenside space.',
      },
    ]),
  },
  {
    id: 'queens-gambit',
    name: "Queen's Gambit",
    eco: 'D06',
    family: '1.d4',
    color: 'white',
    difficulty: 'Beginner',
    style: 'Positional',
    startingMoves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Be7', 'e3', 'O-O'],
    tagline: 'Deflect Black’s central pawn to build an enduring spatial and structural edge.',
    overview:
      "The Queen's Gambit (1.d4 d5 2.c4) is not a true sacrifice—White offers the flank c-pawn to lure Black’s d5-pawn away from the center and can always recover it with superior central control.",
    history:
      'Mentioned in the Göttingen manuscript of 1490 and popularized in the 1927 Capablanca–Alekhine World Championship, it remains the cornerstone of 1.d4 play.',
    objectives: [
      'Challenge Black’s d5 stronghold immediately on move 2.',
      'Develop harmoniously with Nc3, Nf3, Bg5/Bf4, and e3.',
      'Control the c-file and prepare either a minority attack on the queenside or central e3–e4 break.',
    ],
    strengths: [
      'Rock-solid structure with virtually zero risk of quick tactical disaster.',
      'Teaches deep pawn-structure mastery (Carlsbad, IQP, hanging pawns).',
      'Effective at every rating from beginner to super-GM.',
    ],
    weaknesses: [
      'Black has reliable solid defenses (QGD, Slav, Semi-Slav).',
      'Positions can be strategic and require patience to convert small edges.',
    ],
    recommendedLevel: '700 – 2700+ Elo',
    recommendedContinuation: '6.Nf3 Nbd7 7.Rc1 c6 8.Bd3 dxc4 9.Bxc4 Nd5',
    commonMistakes: [
      {
        title: 'Clinging to the gambit pawn with ...b5?',
        badMove: '2...dxc4 3.e3 b5?',
        punishment: '4.a4 c6 5.axb5 cxb5 6.Qf3!',
        explanation:
          'Trying to hold the c4-pawn collapses on the a8–h1 diagonal, winning the a8-rook or a full minor piece.',
      },
      {
        title: 'Blocking the c-pawn with Nc3 before c4',
        badMove: '1.d4 d5 2.Nc3?!',
        punishment: '2...Nf6',
        explanation:
          'In 1.d4 openings, White should almost always push c4 before placing the knight on c3.',
      },
    ],
    tree: line('qg-main', [
      { san: 'd4', explanation: 'Claims central space with the queen already supporting d4.' },
      { san: 'd5', explanation: 'Black prevents White from playing e4 immediately.' },
      {
        san: 'c4',
        tag: "Queen's Gambit",
        explanation: 'Attacks the d5-pawn from the flank to undermine Black’s central grip.',
        arrows: [{ from: 'c4', to: 'd5', color: 'emerald' }],
        highlights: ['d5'],
      },
      {
        san: 'e6',
        tag: "Queen's Gambit Declined",
        explanation: 'Supports d5 solidly, though temporarily hemming in the c8-bishop.',
        branches: [
          ...line('qg-slav', [
            {
              san: 'c6',
              tag: 'Slav Defense',
              explanation: 'Supports d5 while keeping the c8-bishop free to develop to f5 or g4.',
            },
            {
              san: 'Nf3',
              explanation: 'Controls e5 and develops naturally without blocking the c-file.',
            },
            {
              san: 'Nf6',
              explanation: 'Develops the knight and keeps solid control over e4.',
            },
            {
              san: 'Nc3',
              explanation: 'Increases pressure on d5.',
            },
          ]),
          ...line('qg-accepted', [
            {
              san: 'dxc4',
              tag: "Queen's Gambit Accepted",
              explanation: 'Black surrenders the center temporarily to seek active piece play and quick ...c5.',
            },
            {
              san: 'Nf3',
              explanation: 'Prevents ...e5 and prepares e3 and Bxc4.',
            },
            {
              san: 'Nf6',
              explanation: 'Develops smoothly and eyes e4.',
            },
            {
              san: 'e3',
              explanation: 'Opens the diagonal to recapture c4 cleanly.',
            },
          ]),
        ],
      },
      {
        san: 'Nc3',
        explanation: 'Increases pressure on d5 and controls e4.',
      },
      {
        san: 'Nf6',
        explanation: 'Reinforces d5 and prepares ...Be7 and ...O-O.',
      },
      {
        san: 'Bg5',
        explanation: 'Pins the f6-knight to the queen, increasing indirect pressure against d5.',
        arrows: [{ from: 'g5', to: 'd8', color: 'emerald' }],
      },
      {
        san: 'Be7',
        explanation: 'Breaks the pin and prepares kingside castling.',
      },
      {
        san: 'e3',
        explanation: 'Supports d4 and opens the f1-bishop’s diagonal.',
      },
      {
        san: 'O-O',
        explanation: 'Secures Black’s king before counterattacking with ...c5 or ...Nbd7.',
      },
    ]),
  },
  {
    id: 'kings-gambit',
    name: "King's Gambit",
    eco: 'C30',
    family: '1.e4',
    color: 'white',
    difficulty: 'Intermediate',
    style: 'Aggressive',
    startingMoves: ['e4', 'e5', 'f4', 'exf4', 'Nf3', 'g5', 'Bc4', 'Bg7', 'O-O', 'd6'],
    tagline: 'Romantic-era f-file sacrifice unleashing relentless kingside attacks.',
    overview:
      "The King's Gambit (1.e4 e5 2.f4) sacrifices the f-pawn on move two to deflect Black’s e5-pawn, build a massive d4+e4 center, and rip open the f-file for White’s rook against f7.",
    history:
      'The darling of 19th-century Romantic chess—immortalized by Adolf Anderssen’s "Immortal Game" (1851) and revived by Boris Spassky and Hikaru Nakamura.',
    objectives: [
      'Open the f-file for rapid rook pressure after O-O.',
      'Build a dominant d4 + e4 pawn center.',
      'Target f7 with Bc4, Nf3, and tactical piece sacrifices.',
    ],
    strengths: [
      'Immediately drags opponents out of comfort zones into wild tactical territory.',
      'Fast development and clear attacking targets on f7.',
    ],
    weaknesses: [
      'Weakens White’s e1–h4 diagonal around the king.',
      'Well-prepared defenders can counterattack with ...d5 (Falkbeer or Modern Defense).',
    ],
    recommendedLevel: '1000 – 2300 Elo',
    recommendedContinuation: '6.d4 h6 7.c3 Nc6 8.g3 g4 9.Nh4 f3',
    commonMistakes: [
      {
        title: 'Allowing ...Qh4+ without preparation',
        badMove: '2...exf4 3.Bc4 Qh4+ 4.Kf1',
        punishment: 'Black disrupts castling—prefer 3.Nf3 first!',
        explanation:
          '3.Nf3 covers h4 immediately, preventing the disruptive queen check.',
      },
    ],
    tree: line('kg-main', [
      { san: 'e4', explanation: 'Claims the center.' },
      { san: 'e5', explanation: 'Black establishes an equal central foothold.' },
      {
        san: 'f4',
        tag: "King's Gambit",
        explanation: 'Offers the f-pawn to rip open the f-file and construct an overwhelming center.',
        arrows: [{ from: 'f2', to: 'f4', color: 'amber' }],
        highlights: ['f7', 'e5'],
      },
      {
        san: 'exf4',
        tag: "King's Gambit Accepted",
        explanation: 'Black accepts the gambit pawn, aiming to defend solidly or return the pawn for development.',
        branches: line('kg-falkbeer', [
          {
            san: 'd5',
            tag: 'Falkbeer Countergambit',
            explanation: 'Black refuses to defend passively and strikes White’s center immediately.',
          },
          {
            san: 'exd5',
            explanation: 'White accepts the central pawn; capturing f4 instead allows ...Qxd5.',
          },
          {
            san: 'e4',
            explanation: 'Cramping pawn wedge that slows White’s kingside knight.',
          },
        ]),
      },
      {
        san: 'Nf3',
        explanation: 'Crucially covers h4 against ...Qh4+ and develops rapidly.',
        highlights: ['h4'],
      },
      {
        san: 'g5',
        explanation: 'Classical defense clinging to the extra f4-pawn and threatening ...g4.',
      },
      {
        san: 'Bc4',
        explanation: 'Aims straight at f7 and clears the path to castle into the open f-file.',
        arrows: [{ from: 'c4', to: 'f7', color: 'emerald' }],
      },
      {
        san: 'Bg7',
        explanation: 'Develops the bishop and protects the kingside dark squares.',
      },
      {
        san: 'O-O',
        explanation: 'Activates the rook down the half-open f-file immediately.',
      },
      {
        san: 'd6',
        explanation: 'Solidifies the kingside and opens the c8-bishop’s diagonal.',
      },
    ]),
  },
  {
    id: 'london-system',
    name: 'London System',
    eco: 'D02',
    family: '1.d4',
    color: 'white',
    difficulty: 'Beginner',
    style: 'Positional',
    startingMoves: ['d4', 'd5', 'Bf4', 'Nf6', 'e3', 'c5', 'c3', 'Nc6', 'Nd2', 'e6'],
    tagline: 'Ultra-reliable pyramid structure with dark-squared bishop outside the pawn chain.',
    overview:
      'The London System (1.d4 followed by Bf4, e3, Nf3, c3, Bd3) gives White a rock-solid, universal setup that neutralizes early traps while offering dangerous kingside attacking prospects (Ne5, Qf3, Qh3).',
    history:
      'Named after the 1922 London International Tournament and supercharged in the 2010s by Magnus Carlsen, Gata Kamsky, and Ding Liren.',
    objectives: [
      'Develop the dark-squared bishop to f4 before playing e3.',
      'Build the resilient c3–d4–e3 pawn triangle.',
      'Plant a knight on the powerful e5 outpost and attack on the kingside.',
    ],
    strengths: [
      'Low theoretical burden—same structural ideas work against almost any Black setup.',
      'Extremely solid against tactical traps.',
      'Surprisingly potent kingside attacks when Black castles carelessly.',
    ],
    weaknesses: [
      'Can become predictable if played on autopilot.',
      'Black’s ...c5 and ...Qb6 challenges the undefended b2-pawn.',
    ],
    recommendedLevel: '600 – 2500+ Elo',
    recommendedContinuation: '6.Ngf3 Bd6 7.Bg3 O-O 8.Bd3 b6 9.Ne5 Bb7 10.f4',
    commonMistakes: [
      {
        title: 'Playing e3 before Bf4',
        badMove: '1.d4 d5 2.e3?!',
        punishment: 'Traps your own c1-bishop behind the pawn chain.',
        explanation: 'Always place the bishop on f4 before closing the diagonal with e3.',
      },
    ],
    tree: line('london-main', [
      { san: 'd4', explanation: 'Takes central space on the dark squares.' },
      { san: 'd5', explanation: 'Black stakes an equal claim to the center.' },
      {
        san: 'Bf4',
        tag: 'London System',
        explanation: 'Develops the dark-squared bishop outside the pawn chain, controlling e5 and c7.',
        arrows: [{ from: 'c1', to: 'f4', color: 'emerald' }],
        highlights: ['e5', 'c7'],
      },
      { san: 'Nf6', explanation: 'Develops smoothly and controls e4.' },
      {
        san: 'e3',
        explanation: 'Solidifies d4 and opens the f1-bishop’s diagonal.',
        branches: line('london-jobava', [
          {
            san: 'Nc3',
            tag: 'Jobava London',
            explanation: 'Aggressive hybrid threatening Nb5 against c7 and planning f3, g4, or e4.',
          },
          {
            san: 'e6',
            explanation: 'Black develops solidly and prepares ...Bb4 or ...c5.',
          },
          {
            san: 'Nb5',
            explanation: 'Immediately targets the vulnerable c7 square.',
            arrows: [{ from: 'b5', to: 'c7', color: 'amber' }],
          },
        ]),
      },
      {
        san: 'c5',
        explanation: 'Black challenges White’s d4 center right away—the most critical test of the London.',
      },
      {
        san: 'c3',
        explanation: 'Completes the iconic London pyramid (c3–d4–e3), keeping d4 rock solid.',
        highlights: ['c3', 'd4', 'e3'],
      },
      { san: 'Nc6', explanation: 'Adds pressure to d4 and prepares ...Qb6 or ...e6.' },
      {
        san: 'Nd2',
        explanation: 'Flexible knight development supporting e4 and f3 without blocking the c-pawn.',
      },
      {
        san: 'e6',
        explanation: 'Prepares ...Bd6 to challenge White’s prized f4-bishop.',
      },
    ]),
  },
  {
    id: 'kings-indian-defense',
    name: "King's Indian Defense",
    eco: 'E60',
    family: '1.d4',
    color: 'black',
    difficulty: 'Advanced',
    style: 'Aggressive',
    startingMoves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6', 'Nf3', 'O-O'],
    tagline: 'Hypermodern counterpunch inviting White’s center before launching a kingside storm.',
    overview:
      "The King's Indian Defense (1.d4 Nf6 2.c4 g6 3.Nc3 Bg7 4.e4 d6) deliberately allows White a broad pawn center so Black can undermine it with ...e5 or ...c5 and unleash a ferocious kingside mating attack with ...f5–f4 and ...g5.",
    history:
      'Pioneered by Bronstein and Boleslavsky in the 1940s and weaponized into a legendary attacking force by Bobby Fischer and Garry Kasparov.',
    objectives: [
      'Fianchetto the g7-bishop and castle quickly.',
      'Counterstrike White’s center with ...e5 (or ...c5).',
      'If White closes the center with d5, launch ...f5, ...Nf6–e8/h5, and a full-scale kingside pawn storm.',
    ],
    strengths: [
      'Explosive winning chances with Black against 1.d4.',
      'Clear, thematic attacking plans when the center locks.',
    ],
    weaknesses: [
      'White enjoys more space and a fast queenside attack (c4–c5).',
      'Demands fearless calculation in sharp pawn races.',
    ],
    recommendedLevel: '1300 – 2700+ Elo',
    recommendedContinuation: '6.Be2 e5 7.O-O Nc6 8.d5 Ne7 9.Ne1 Nd7 10.Nd3 f5',
    commonMistakes: [
      {
        title: 'Playing ...e5 before castling against 5.Be2',
        badMove: '4...e5?! 5.dxe5 dxe5 6.Qxd8+ Kxd8',
        punishment: 'Black loses castling rights unnecessarily.',
        explanation: 'Play ...d6 and ...O-O first so ...e5 never allows a disruptive queen trade on d8.',
      },
    ],
    tree: line('kid-main', [
      { san: 'd4', explanation: 'Claims central space.' },
      { san: 'Nf6', explanation: 'Develops flexibly while controlling e4 and d5.' },
      { san: 'c4', explanation: 'Expands on the queenside and controls d5.' },
      {
        san: 'g6',
        tag: "King's Indian Defense",
        explanation: 'Prepares to fianchetto the dark-squared bishop to g7.',
        arrows: [{ from: 'f8', to: 'g7', color: 'violet' }],
      },
      { san: 'Nc3', explanation: 'Prepares e2–e4 to establish a full central pawn presence.' },
      {
        san: 'Bg7',
        explanation: 'The crown jewel of the KID: controls the long a1–h8 diagonal.',
        highlights: ['g7', 'd4'],
      },
      { san: 'e4', explanation: 'White builds the imposing broad pawn center.' },
      { san: 'd6', explanation: 'Stops e5 and prepares ...O-O followed by ...e5.' },
      {
        san: 'Nf3',
        tag: 'Classical Variation',
        explanation: 'Develops naturally toward the center.',
        branches: line('kid-samisch', [
          {
            san: 'f3',
            tag: 'Sämisch Variation',
            explanation: 'Overprotects e4, prevents ...Ng4, and prepares Be3, Qd2, and a kingside g4–h4 storm.',
          },
          {
            san: 'O-O',
            explanation: 'Completes kingside safety.',
          },
          {
            san: 'Be3',
            explanation: 'Solidifies d4 and prepares Qd2.',
          },
        ]),
      },
      { san: 'O-O', explanation: 'Tucks the king safely away before striking the center.' },
      { san: 'Be2', explanation: 'Prepares kingside castling.' },
      {
        san: 'e5',
        explanation: 'The classic KID central strike! Forces White to decide between d5, dxe5, or maintaining tension.',
        arrows: [{ from: 'e7', to: 'e5', color: 'violet' }],
      },
    ]),
  },
  {
    id: 'caro-kann-defense',
    name: 'Caro-Kann Defense',
    eco: 'B10',
    family: '1.e4',
    color: 'black',
    difficulty: 'Beginner',
    style: 'Defensive',
    startingMoves: ['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Bf5', 'Ng3', 'Bg6'],
    tagline: 'Ironclad pawn structure with an active light-squared bishop.',
    overview:
      'The Caro-Kann Defense (1.e4 c6) prepares 2...d5 while keeping the c8-bishop completely unobstructed—giving Black an ultra-solid pawn structure and outstanding endgame prospects.',
    history:
      'Named after Horatio Caro and Marcus Kann (1886) and championed by World Champions Anatoly Karpov, Tigran Petrosian, and Vishy Anand.',
    objectives: [
      'Challenge White’s e4-pawn with ...c6 and ...d5.',
      'Develop the light-squared bishop to f5 or g4 BEFORE playing ...e6.',
      'Reach a rock-solid, structurally healthy middlegame and endgame.',
    ],
    strengths: [
      'Nearly impossible for White to smash with cheap early traps.',
      'Superior endgame pawn structure with no weak light-squared bishop.',
      'Easy-to-understand strategic plans.',
    ],
    weaknesses: [
      'Slightly less space early on compared to the Sicilian.',
      'Black must respect White’s space in the Advance Variation (3.e5).',
    ],
    recommendedLevel: '700 – 2600+ Elo',
    recommendedContinuation: '6.h4 h6 7.Nf3 Nd7 8.h5 Bh7 9.Bd3 Bxd3 10.Qxd3 e6',
    commonMistakes: [
      {
        title: 'Smothered Mate Trap in the Classical Caro-Kann',
        badMove: '4...Nd7 5.Qe2 Ngf6??',
        punishment: '6.Nd6#!',
        explanation:
          'Because the e7-pawn is pinned to the king by Qe2, 6.Nd6 is an instant smothered checkmate!',
      },
    ],
    tree: line('carokann-main', [
      { san: 'e4', explanation: 'White takes the center.' },
      {
        san: 'c6',
        tag: 'Caro-Kann Defense',
        explanation: 'Prepares ...d5 without blocking the c8-bishop.',
        highlights: ['d5', 'c8'],
      },
      { san: 'd4', explanation: 'Claims full central space.' },
      { san: 'd5', explanation: 'Immediately challenges the e4-pawn.' },
      {
        san: 'Nc3',
        tag: 'Classical Variation',
        explanation: 'Defends e4 and develops naturally.',
        branches: line('carokann-advance', [
          {
            san: 'e5',
            tag: 'Advance Variation',
            explanation: 'White grabs space and denies f6 to Black’s knight.',
          },
          {
            san: 'Bf5',
            explanation: 'Gets the light-squared bishop outside the pawn chain before playing ...e6.',
            arrows: [{ from: 'c8', to: 'f5', color: 'violet' }],
          },
          {
            san: 'Nf3',
            explanation: 'Solid Short System development.',
          },
          {
            san: 'e6',
            explanation: 'Locks in a rock-solid pawn chain, preparing ...c5 next.',
          },
        ]),
      },
      { san: 'dxe4', explanation: 'Opens the center and gives Black a clean structural target.' },
      { san: 'Nxe4', explanation: 'Centralizes the knight.' },
      {
        san: 'Bf5',
        explanation: 'Develops the bishop actively with tempo against the e4-knight.',
        arrows: [{ from: 'c8', to: 'f5', color: 'violet' }],
      },
      { san: 'Ng3', explanation: 'Chases the bishop while preparing Nf3 and Bd3.' },
      {
        san: 'Bg6',
        explanation: 'Maintains the bishop on the h7–b1 diagonal, ready to meet h4 with ...h6.',
      },
    ]),
  },
  {
    id: 'french-defense',
    name: 'French Defense',
    eco: 'C00',
    family: '1.e4',
    color: 'black',
    difficulty: 'Intermediate',
    style: 'Positional',
    startingMoves: ['e4', 'e6', 'd4', 'd5', 'Nc3', 'Bb4', 'e5', 'c5', 'a3', 'Bxc3+'],
    tagline: 'Resilient counterattacking pawn chain striking at the base of White’s center.',
    overview:
      'The French Defense (1.e4 e6 2.d4 d5) invites White to advance e4–e5 so Black can relentlessly undermine the base of White’s pawn chain with ...c5, ...Nc6, ...Qb6, and ...f6.',
    history:
      'Named after a 1834 correspondence match won by Paris against London, and mastered by Mikhail Botvinnik, Viktor Korchnoi, and Wolfgang Uhlmann.',
    objectives: [
      'Attack the base of White’s d4–e5 pawn chain with ...c5 and ...f6.',
      'Generate intense pressure on d4 with ...Nc6 and ...Qb6.',
      'Trade off or reactivate the traditionally passive c8-bishop.',
    ],
    strengths: [
      'Deeply strategic, counterattacking structure with clear pawn breaks.',
      'Thrives in closed and semi-closed tactical battles.',
    ],
    weaknesses: [
      'The c8 light-squared bishop is initially blocked by the e6-pawn.',
      'White often enjoys kingside attacking chances while Black hits the queenside.',
    ],
    recommendedLevel: '1000 – 2600+ Elo',
    recommendedContinuation: '6.bxc3 Ne7 7.Qg4 Qc7 8.Qxg7 Rg8 9.Qxh7 cxd4',
    commonMistakes: [
      {
        title: 'Forgetting to play ...c5',
        badMove: '3.e5 Ne7 4.Nf3 Nbc6?!',
        punishment: 'White maintains an unchallenged bind on d4 and e5.',
        explanation: 'Without ...c5, Black stays cramped forever—strike d4 early!',
      },
    ],
    tree: line('french-main', [
      { san: 'e4', explanation: 'Claims the center.' },
      {
        san: 'e6',
        tag: 'French Defense',
        explanation: 'Prepares ...d5 while keeping the kingside f7 square heavily fortified.',
      },
      { san: 'd4', explanation: 'Builds the classic two-pawn center.' },
      { san: 'd5', explanation: 'Immediately attacks e4.' },
      {
        san: 'Nc3',
        explanation: 'The sharpest mainline defense of e4.',
        branches: line('french-advance', [
          {
            san: 'e5',
            tag: 'Advance Variation',
            explanation: 'Locks the center early to claim kingside space.',
          },
          {
            san: 'c5',
            explanation: 'Strikes directly at the base of White’s pawn chain on d4.',
            arrows: [{ from: 'c5', to: 'd4', color: 'violet' }],
          },
          {
            san: 'c3',
            explanation: 'Reinforces d4 so White can recapture with a pawn.',
          },
          {
            san: 'Nc6',
            explanation: 'Piles more pressure onto d4.',
          },
        ]),
      },
      {
        san: 'Bb4',
        tag: 'Winawer Variation',
        explanation: 'Pins the c3-knight, threatening ...dxe4 and doubling White’s c-pawns.',
        arrows: [{ from: 'b4', to: 'e1', color: 'violet' }],
      },
      { san: 'e5', explanation: 'Gains space and avoids losing e4.' },
      {
        san: 'c5',
        explanation: 'Undermines d4 immediately—the lifeblood of the French Defense.',
      },
      { san: 'a3', explanation: 'Forces the b4-bishop to declare its intentions.' },
      {
        san: 'Bxc3+',
        explanation: 'Shatters White’s queenside pawn structure in exchange for the dark-squared bishop.',
      },
    ]),
  },
  {
    id: 'scandinavian-defense',
    name: 'Scandinavian Defense',
    eco: 'B01',
    family: '1.e4',
    color: 'black',
    difficulty: 'Beginner',
    style: 'Tactical',
    startingMoves: ['e4', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qa5', 'd4', 'Nf6', 'Nf3', 'c6'],
    tagline: 'Direct move-one central confrontation clearing the d-file instantly.',
    overview:
      'The Scandinavian Defense (1.e4 d5) immediately disrupts White’s opening routine on move one. After 2.exd5 Qxd5 3.Nc3 Qa5 (or ...Qd6), Black develops a Caro-Kann-like fortress with ...c6, ...Bf5, and ...e6.',
    history:
      'One of the oldest recorded openings (first documented in Valencia, 1475) and famously used by Viswanathan Anand against Garry Kasparov in the 1995 World Championship.',
    objectives: [
      'Eliminate White’s e4-pawn on move one.',
      'Retreat the queen safely to a5 or d6 and build a solid ...c6/...e6 wall.',
      'Develop the light-squared bishop actively to f5 or g4 before ...e6.',
    ],
    strengths: [
      'Forces White off mainline 1.e4 theory on move one.',
      'Compact, easy-to-learn repertoire for Black.',
    ],
    weaknesses: [
      'Early queen sortie lets White gain a tempo with Nc3.',
      'Black must avoid careless queen moves that allow discovery tactics.',
    ],
    recommendedLevel: '600 – 2300 Elo',
    recommendedContinuation: '6.Bc4 Bf5 7.Bd2 e6 8.Qe2 Bb4 9.O-O-O Nbd7',
    commonMistakes: [
      {
        title: 'Leaving the queen exposed on d5 or e5',
        badMove: '3.Nc3 Qe5+?!',
        punishment: '4.Be2 followed by Nf3 and d4 with huge tempo gains.',
        explanation: 'Retreating to a5 or d6 keeps the queen safe from repeated harassment.',
      },
    ],
    tree: line('scandi-main', [
      { san: 'e4', explanation: 'White opens centrally.' },
      {
        san: 'd5',
        tag: 'Scandinavian Defense',
        explanation: 'Challenges e4 on move one, forcing immediate clarification.',
        arrows: [{ from: 'd5', to: 'e4', color: 'violet' }],
      },
      { san: 'exd5', explanation: 'The principled capture; avoiding it gives Black easy equality.' },
      {
        san: 'Qxd5',
        explanation: 'Reclaims the pawn immediately with the queen.',
        branches: line('scandi-modern', [
          {
            san: 'Nf6',
            tag: 'Modern Scandinavian',
            explanation: 'Delays recapturing on d5 so Black avoids losing time with the queen.',
          },
          {
            san: 'd4',
            explanation: 'White claims central space rather than clinging awkwardly to d5.',
          },
          {
            san: 'Nxd5',
            explanation: 'Black recaptures cleanly with the knight.',
          },
        ]),
      },
      {
        san: 'Nc3',
        explanation: 'Develops with gain of tempo against Black’s queen.',
        arrows: [{ from: 'c3', to: 'd5', color: 'emerald' }],
      },
      {
        san: 'Qa5',
        tag: 'Main Line ...Qa5',
        explanation: 'Pins the c3-knight to the king once White pushes d4 and keeps the queen safe.',
      },
      { san: 'd4', explanation: 'Claims central space and opens the c1-bishop.' },
      { san: 'Nf6', explanation: 'Develops naturally and controls e4 and d5.' },
      { san: 'Nf3', explanation: 'Prepares Bc4 or Bd2 and castling.' },
      {
        san: 'c6',
        explanation: 'Creates an escape route for the queen to c7 and controls b5 and d5.',
        highlights: ['c7', 'b5'],
      },
    ]),
  },
  {
    id: 'english-opening',
    name: 'English Opening',
    eco: 'A10',
    family: 'Flank',
    color: 'white',
    difficulty: 'Intermediate',
    style: 'Positional',
    startingMoves: ['c4', 'e5', 'Nc3', 'Nf6', 'Nf3', 'Nc6', 'g3', 'd5', 'cxd5', 'Nxd5'],
    tagline: 'Hypermodern flank control fighting for the d5 square from the wing.',
    overview:
      'The English Opening (1.c4) controls the d5 square from the flank and frequently produces a Reversed Sicilian where White plays with an extra tempo and a razor-sharp g2-bishop.',
    history:
      'Named after Howard Staunton’s use in the 1843 match against Saint-Amant and beloved by Mikhail Botvinnik, Anatoly Karpov, and Magnus Carlsen.',
    objectives: [
      'Control the d5 square with c4, Nc3, and a fianchettoed Bg2.',
      'Maintain high flexibility to transpose into favorable 1.d4 or Reversed Sicilian structures.',
      'Pressure the queenside along the long a8–h1 diagonal and open c-file.',
    ],
    strengths: [
      'Sidesteps heavy 1.e4 and 1.d4 theory.',
      'Rich positional maneuvering and enduring pressure on dark/light squares.',
    ],
    weaknesses: [
      'Less forcing than 1.e4; Black has many playable replies (...e5, ...c5, ...Nf6).',
    ],
    recommendedLevel: '1100 – 2700+ Elo',
    recommendedContinuation: '6.Bg2 Nb6 7.O-O Be7 8.a3 O-O 9.b4 Be6 10.d3',
    commonMistakes: [
      {
        title: 'Playing d4 prematurely without preparation',
        badMove: '1.c4 e5 2.Nc3 Nf6 3.d4?!',
        punishment: '3...exd4 4.Qxd4 Nc6',
        explanation: 'Gives Black free development tempi against the queen.',
      },
    ],
    tree: line('english-main', [
      {
        san: 'c4',
        tag: 'English Opening',
        explanation: 'Stakes an immediate flank claim on d5 while keeping central pawns flexible.',
        arrows: [{ from: 'c4', to: 'd5', color: 'emerald' }],
        highlights: ['d5'],
      },
      {
        san: 'e5',
        tag: 'Reversed Sicilian',
        explanation: 'Black grabs central space—effectively entering a Sicilian Defense with colors reversed.',
        branches: line('english-sym', [
          {
            san: 'c5',
            tag: 'Symmetrical English',
            explanation: 'Black mirrors White’s grip on the central d4/d5 squares.',
          },
          {
            san: 'Nc3',
            explanation: 'Controls d5 and prepares g3 and Bg2.',
          },
          {
            san: 'Nc6',
            explanation: 'Develops symmetrically.',
          },
          {
            san: 'g3',
            explanation: 'Fianchettoes the light-squared bishop to dominate the long diagonal.',
          },
        ]),
      },
      { san: 'Nc3', explanation: 'Tightens control over d5 and e4.' },
      { san: 'Nf6', explanation: 'Develops smoothly and prepares ...d5 or ...Bb4.' },
      { san: 'Nf3', explanation: 'Attacks e5 and prepares g3 + Bg2.' },
      { san: 'Nc6', explanation: 'Defends e5, reaching the Four Knights English.' },
      {
        san: 'g3',
        explanation: 'Prepares the powerhouse Bg2 fianchetto.',
        arrows: [{ from: 'f1', to: 'g2', color: 'cyan' }],
      },
      { san: 'd5', explanation: 'Black opens the center immediately.' },
      { san: 'cxd5', explanation: 'Trades wing pawn for central pawn—just like an Open Sicilian a tempo up!' },
      { san: 'Nxd5', explanation: 'Centralizes the knight, setting up a rich dynamic middlegame.' },
    ]),
  },
  {
    id: 'vienna-game',
    name: 'Vienna Game',
    eco: 'C25',
    family: '1.e4',
    color: 'white',
    difficulty: 'Beginner',
    style: 'Aggressive',
    startingMoves: ['e4', 'e5', 'Nc3', 'Nf6', 'f4', 'd5', 'fxe5', 'Nxe4', 'Nf3', 'Be7'],
    tagline: 'Delayed King’s Gambit power with bulletproof e4 protection.',
    overview:
      'The Vienna Game (1.e4 e5 2.Nc3) defends e4 first and keeps the f-pawn unblocked, preparing an improved f2–f4 strike (Vienna Gambit) without allowing Black’s annoying early queen checks.',
    history:
      'Developed by Austrian master Carl Hamppe in the 1840s and popularized in modern online and master chess as a lethal club-level weapon.',
    objectives: [
      'Protect e4 solidly with Nc3 before launching f2–f4.',
      'Exploit Black’s missteps if they greedily accept 3.f4 exf4 with 4.e5!',
      'Seize rapid central development and open f-file rook pressure.',
    ],
    strengths: [
      'Devastating practical win rate against unprepared opponents.',
      'Combines solid positional lines (Bc4 + d3) with ferocious gambits (3.f4).',
    ],
    weaknesses: [
      'Against 3...d5, White must play accurately to maintain an edge.',
    ],
    recommendedLevel: '800 – 2300 Elo',
    recommendedContinuation: '6.d4 O-O 7.Bd3 f5 8.exf6 Bxf6 9.O-O Nc6',
    commonMistakes: [
      {
        title: 'Accepting the Vienna Gambit with 3...exf4?',
        badMove: '3.f4 exf4?',
        punishment: '4.e5! Ng8 5.Nf3',
        explanation: 'The f6-knight has no safe forward square and must retreat all the way home to g8!',
      },
    ],
    tree: line('vienna-main', [
      { san: 'e4', explanation: 'Claims the center.' },
      { san: 'e5', explanation: 'Black meets e4 directly.' },
      {
        san: 'Nc3',
        tag: 'Vienna Game',
        explanation: 'Defends e4 cleanly and keeps the f-pawn unobstructed for f2–f4.',
        highlights: ['f4', 'e4'],
      },
      {
        san: 'Nf6',
        explanation: 'Develops with tempo on e4, though inviting the Vienna Gambit.',
        branches: line('vienna-copycat', [
          {
            san: 'Nc6',
            tag: 'Max Lange Defense',
            explanation: 'Black develops the queenside knight first to discourage f4.',
          },
          {
            san: 'Bc4',
            explanation: 'Aims at f7 and keeps f4 in reserve.',
          },
          {
            san: 'Nf6',
            explanation: 'Now Black develops the kingside knight.',
          },
          {
            san: 'd3',
            explanation: 'Prepares f4 safely after solidifying e4.',
          },
        ]),
      },
      {
        san: 'f4',
        tag: 'Vienna Gambit',
        explanation: 'Strikes Black’s center; if Black plays 3...exf4?, 4.e5! sends the knight back to g8.',
        arrows: [{ from: 'f2', to: 'f4', color: 'amber' }],
      },
      {
        san: 'd5',
        explanation: 'The only principled counterstrike—challenging e4 immediately.',
      },
      { san: 'fxe5', explanation: 'Opens the f-file and kicks the f6-knight.' },
      { san: 'Nxe4', explanation: 'Black leaps into the center to stay active.' },
      { san: 'Nf3', explanation: 'Develops cleanly and stops ...Qh4+.' },
      { san: 'Be7', explanation: 'Prepares castling and keeps the position balanced.' },
    ]),
  },
  {
    id: 'pirc-defense',
    name: 'Pirc Defense',
    eco: 'B07',
    family: '1.e4',
    color: 'black',
    difficulty: 'Intermediate',
    style: 'Defensive',
    startingMoves: ['e4', 'd6', 'd4', 'Nf6', 'Nc3', 'g6', 'f4', 'Bg7', 'Nf3', 'O-O'],
    tagline: 'Hypermodern counterattack letting White overextend before striking back.',
    overview:
      'Named after Slovenian GM Vasja Pirc, the Pirc Defense (1.e4 d6 2.d4 Nf6 3.Nc3 g6) invites White to build a massive center with e4–d4–f4 so Black can undermine it from the wings with ...Bg7, ...c5, or ...e5.',
    history:
      'Gained worldwide prominence in the 1960s and was famously deployed by Bobby Fischer in Game 17 of the 1972 World Championship.',
    objectives: [
      'Complete kingside fianchetto (...g6, ...Bg7, ...O-O) rapidly.',
      'Provoke White into overextending central pawns.',
      'Strike the center dynamically with ...c5 or ...e5 once developed.',
    ],
    strengths: [
      'Flexible, asymmetric positions rich in counterattacking potential.',
      'Avoids forcing 1.e4 e5 theoretical traps.',
    ],
    weaknesses: [
      'White gets an imposing center and dangerous Austrian Attack (f4) options.',
      'Requires cool nerves while temporarily cramped.',
    ],
    recommendedLevel: '1100 – 2400 Elo',
    recommendedContinuation: '6.Bd3 Na6 7.O-O c5 8.d5 Nc7 9.a4 e6',
    commonMistakes: [
      {
        title: 'Passive play allowing e4–e5 steamroller',
        badMove: '5...O-O 6.Bd3 Nbd7? 7.e5!',
        punishment: 'White overwhelms Black’s kingside.',
        explanation: 'Prepare ...c5 or ...Nc6/Na6 actively to put pressure on d4.',
      },
    ],
    tree: line('pirc-main', [
      { san: 'e4', explanation: 'White claims the center.' },
      {
        san: 'd6',
        tag: 'Pirc Defense',
        explanation: 'Controls e5 and invites White to commit centrally.',
      },
      { san: 'd4', explanation: 'White builds the full two-pawn center.' },
      { san: 'Nf6', explanation: 'Attacks e4 immediately, compelling Nc3.' },
      { san: 'Nc3', explanation: 'Defends e4 while developing.' },
      {
        san: 'g6',
        explanation: 'Prepares ...Bg7 to fire along the a1–h8 diagonal.',
        arrows: [{ from: 'f8', to: 'g7', color: 'violet' }],
      },
      {
        san: 'f4',
        tag: 'Austrian Attack',
        explanation: 'White’s most aggressive test: constructs a three-pawn center aiming for e5.',
        highlights: ['e5', 'f4'],
        branches: line('pirc-classical', [
          {
            san: 'Nf3',
            tag: 'Classical System',
            explanation: 'Sound, classical development planning Be2 and O-O.',
          },
          {
            san: 'Bg7',
            explanation: 'Completes the fianchetto.',
          },
          {
            san: 'Be2',
            explanation: 'Prepares safe kingside castling.',
          },
          {
            san: 'O-O',
            explanation: 'Black castles cleanly before striking with ...c5 or ...e5.',
          },
        ]),
      },
      { san: 'Bg7', explanation: 'Targets d4 and prepares ...O-O.' },
      { san: 'Nf3', explanation: 'Supports d4 and prepares Bd3.' },
      { san: 'O-O', explanation: 'Secures the king before launching the ...c5 counterstrike.' },
    ]),
  },
  {
    id: 'nimzo-indian-defense',
    name: 'Nimzo-Indian Defense',
    eco: 'E20',
    family: '1.d4',
    color: 'black',
    difficulty: 'Advanced',
    style: 'Positional',
    startingMoves: ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4', 'e3', 'O-O', 'Bd3', 'd5'],
    tagline: 'Aron Nimzowitsch’s masterpiece controlling e4 through piece pressure.',
    overview:
      'The Nimzo-Indian Defense (1.d4 Nf6 2.c4 e6 3.Nc3 Bb4) is widely regarded as the most respected strategic defense to 1.d4. By pinning the c3-knight, Black neutralizes White’s e4 push and threatens structural damage via ...Bxc3+.',
    history:
      'Introduced by hypermodern pioneer Aron Nimzowitsch in the 1920s and trusted by virtually every World Champion since Capablanca.',
    objectives: [
      'Control the crucial e4 square with ...Nf6 and ...Bb4.',
      'Castle quickly and challenge the center with ...d5 or ...c5.',
      'Exploit doubled c-pawns if White allows ...Bxc3+.',
    ],
    strengths: [
      'Extraordinarily sound—favored at the highest GM levels for a century.',
      'Rapid kingside development and rich positional imbalance.',
    ],
    weaknesses: [
      'Often concedes the bishop pair to White in exchange for structural pressure.',
      'Requires understanding diverse pawn structures.',
    ],
    recommendedLevel: '1400 – 2800 Elo',
    recommendedContinuation: '6.Nf3 c5 7.O-O Nc6 8.a3 Bxc3 9.bxc3 dxc4 10.Bxc4 Qc7',
    commonMistakes: [
      {
        title: 'Trading on c3 without provocation',
        badMove: '4.e3 Bxc3+?! 5.bxc3',
        punishment: 'White gets the bishop pair and a huge center for free.',
        explanation: 'Wait until White invests a tempo like a3 or Qc2, or until ...c5/...d5 is ready.',
      },
    ],
    tree: line('nimzo-main', [
      { san: 'd4', explanation: 'White opens centrally.' },
      { san: 'Nf6', explanation: 'Controls e4 and d5 flexibly.' },
      { san: 'c4', explanation: 'Expands queenside space.' },
      { san: 'e6', explanation: 'Opens the f8-bishop’s diagonal to b4.' },
      { san: 'Nc3', explanation: 'Prepares e4.' },
      {
        san: 'Bb4',
        tag: 'Nimzo-Indian Defense',
        explanation: 'Pins the c3-knight immediately, seizing iron grip over e4.',
        arrows: [{ from: 'b4', to: 'e1', color: 'violet' }],
        highlights: ['e4', 'c3'],
      },
      {
        san: 'e3',
        tag: 'Rubinstein System',
        explanation: 'Solid, flexible reply preparing Bd3, Ne2/Nf3, and O-O.',
        branches: line('nimzo-classical', [
          {
            san: 'Qc2',
            tag: 'Classical Variation',
            explanation: 'Controls e4 and prevents doubled c-pawns by recapturing on c3 with the queen.',
          },
          {
            san: 'O-O',
            explanation: 'Prioritizes rapid king safety.',
          },
          {
            san: 'a3',
            explanation: 'Forces the bishop to capture on c3.',
          },
          {
            san: 'Bxc3+',
            explanation: 'Black gives up the bishop pair in return for a lead in development.',
          },
          {
            san: 'Qxc3',
            explanation: 'Keeps White’s pawn structure intact.',
          },
        ]),
      },
      { san: 'O-O', explanation: 'Gets the king safe immediately.' },
      { san: 'Bd3', explanation: 'Develops toward the kingside and eyes e4.' },
      {
        san: 'd5',
        explanation: 'Stakes out a central pawn before White can achieve e4 comfortably.',
      },
    ]),
  },
  {
    id: 'catalan-opening',
    name: 'Catalan Opening',
    eco: 'E00',
    family: '1.d4',
    color: 'white',
    difficulty: 'Advanced',
    style: 'Positional',
    startingMoves: ['d4', 'Nf6', 'c4', 'e6', 'g3', 'd5', 'Bg2', 'Be7', 'Nf3', 'O-O'],
    tagline: 'Queen’s Gambit structure turbocharged by the relentless g2-bishop laser.',
    overview:
      'The Catalan Opening (1.d4 Nf6 2.c4 e6 3.g3 d5 4.Bg2) combines the central strength of the Queen’s Gambit with a fianchettoed light-squared bishop on g2 that radiates long-term pressure across Black’s entire queenside.',
    history:
      'Coined by Savielly Tartakower at the 1929 Barcelona tournament in Catalonia and elevated to modern perfection by Vladimir Kramnik and Magnus Carlsen.',
    objectives: [
      'Unleash the g2-bishop along the open h1–a8 diagonal.',
      'Even if Black captures ...dxc4, enjoy huge positional compensation and pressure on b7 and c6.',
      'Squeeze Black slowly on the queenside and in technical endgames.',
    ],
    strengths: [
      'One of the highest-scoring positional weapons in modern grandmaster chess.',
      'Safe king and relentless long-term pressure.',
    ],
    weaknesses: [
      'Requires accurate positional intuition to prove compensation for the c4-pawn.',
    ],
    recommendedLevel: '1400 – 2800 Elo',
    recommendedContinuation: '6.O-O dxc4 7.Qc2 a6 8.Qxc4 b5 9.Qc2 Bb7',
    commonMistakes: [
      {
        title: 'Blocking the g2-bishop prematurely with Nc3 before checking ...dxc4',
        badMove: '4.Bg2 Be7 5.Nc3?!',
        punishment: '5...dxc4 lets Black hold comfortably without facing Qc2/Ne5.',
        explanation: 'Develop Nf3 and O-O first so White keeps Qc2, Ne5, and Na3–c4 options open.',
      },
    ],
    tree: line('catalan-main', [
      { san: 'd4', explanation: 'Claims central space.' },
      { san: 'Nf6', explanation: 'Develops flexibly.' },
      { san: 'c4', explanation: 'Pressures d5 and gains queenside space.' },
      { san: 'e6', explanation: 'Prepares ...d5 or ...Bb4+.' },
      {
        san: 'g3',
        tag: 'Catalan Opening',
        explanation: 'Prepares the signature Catalan bishop on g2.',
        arrows: [{ from: 'f1', to: 'g2', color: 'emerald' }],
      },
      { san: 'd5', explanation: 'Stakes out the center.' },
      {
        san: 'Bg2',
        explanation: 'Seizes the long h1–a8 diagonal, aiming directly at Black’s queenside.',
        arrows: [{ from: 'g2', to: 'a8', color: 'cyan' }],
        highlights: ['d5', 'b7'],
      },
      {
        san: 'Be7',
        tag: 'Closed Catalan',
        explanation: 'Solidly prepares castling while keeping the central tension.',
        branches: line('catalan-open', [
          {
            san: 'dxc4',
            tag: 'Open Catalan',
            explanation: 'Black accepts the c4-pawn immediately, challenging White to prove compensation.',
          },
          {
            san: 'Nf3',
            explanation: 'Develops smoothly and prepares O-O and Ne5/Qc2.',
          },
          {
            san: 'Be7',
            explanation: 'Prepares to castle quickly.',
          },
          {
            san: 'O-O',
            explanation: 'White castles before reclaiming c4 with Qc2 or Qa4+.',
          },
        ]),
      },
      { san: 'Nf3', explanation: 'Controls e5 and prepares kingside castling.' },
      { san: 'O-O', explanation: 'Black completes development; White now plays O-O and Qc2.' },
    ]),
  },
];

export function getOpeningById(id: string): OpeningData | undefined {
  return OPENINGS.find((o) => o.id === id);
}

export function getOpeningOfTheDay(date = new Date()): OpeningData {
  const daySeed = date.getFullYear() * 366 + date.getMonth() * 31 + date.getDate();
  return OPENINGS[daySeed % OPENINGS.length];
}
