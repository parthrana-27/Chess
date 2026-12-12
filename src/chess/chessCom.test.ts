import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeChessComOpenings,
  formatOpeningSlugFromUrl,
  mapRatingToSparElo,
  normalizeArchiveGame,
  normalizeChessComUsername,
  summarizeChessComRatings,
} from './chessCom.ts';

test('normalizeChessComUsername and mapRatingToSparElo handle profile URLs and ELO bounds', () => {
  assert.equal(normalizeChessComUsername('https://www.chess.com/member/Hikaru'), 'hikaru');
  assert.equal(normalizeChessComUsername(' @MagnusCarlsen '), 'magnuscarlsen');
  assert.equal(mapRatingToSparElo(950), 1320);
  assert.equal(mapRatingToSparElo(1548), 1548);
  assert.equal(mapRatingToSparElo(3100), 2600);
  assert.equal(mapRatingToSparElo(null), 1600);
});

test('formatOpeningSlugFromUrl strips move notation suffix cleanly', () => {
  assert.equal(
    formatOpeningSlugFromUrl('https://www.chess.com/openings/Sicilian-Defense-Open-2...Nc6-3.d4'),
    'Sicilian Defense Open'
  );
  assert.equal(
    formatOpeningSlugFromUrl('https://www.chess.com/openings/Italian-Game-Giuoco-Pianissimo'),
    'Italian Game Giuoco Pianissimo'
  );
});

test('summarizeChessComRatings selects most active time control and computes Stockfish ELO', () => {
  const summary = summarizeChessComRatings({
    chess_rapid: { last: { rating: 1480 }, best: { rating: 1525 }, record: { win: 40, loss: 32, draw: 4 } },
    chess_blitz: { last: { rating: 1390 }, record: { win: 10, loss: 12, draw: 1 } },
  });
  assert.equal(summary.primaryTimeClass, 'rapid');
  assert.equal(summary.primaryRating, 1480);
  assert.equal(summary.recommendedSparElo, 1480);
  assert.equal(summary.ratings.rapid?.wins, 40);
});

test('normalizeArchiveGame and analyzeChessComOpenings identify weakest lines accurately', () => {
  const sampleSicilianLossPgn = `[Event "Live Chess"]
[White "OpponentA"]
[Black "TestPlayer"]
[ECO "B20"]
[ECOUrl "https://www.chess.com/openings/Sicilian-Defense-2.Nf3-Nc6"]

1. e4 c5 2. Nf3 Nc6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 e5 0-1`;

  const sampleItalianWinPgn = `[Event "Live Chess"]
[White "TestPlayer"]
[Black "OpponentB"]
[ECO "C50"]
[ECOUrl "https://www.chess.com/openings/Italian-Game"]

1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 Nf6 1-0`;

  const g1 = normalizeArchiveGame(
    {
      url: 'https://www.chess.com/game/live/1001',
      pgn: sampleSicilianLossPgn,
      time_class: 'rapid',
      rules: 'chess',
      end_time: 1700000100,
      white: { username: 'OpponentA', rating: 1490, result: 'win' },
      black: { username: 'TestPlayer', rating: 1475, result: 'resigned' },
    },
    'testplayer'
  );
  const g2 = normalizeArchiveGame(
    {
      url: 'https://www.chess.com/game/live/1002',
      pgn: sampleItalianWinPgn,
      time_class: 'rapid',
      rules: 'chess',
      end_time: 1700000200,
      white: { username: 'TestPlayer', rating: 1485, result: 'win' },
      black: { username: 'OpponentB', rating: 1460, result: 'checkmated' },
    },
    'testplayer'
  );

  assert.ok(g1 && g2);
  assert.equal(g1.userColor, 'black');
  assert.equal(g1.result, 'loss');
  assert.equal(g1.matchedOpeningId, 'sicilian-defense');

  assert.equal(g2.userColor, 'white');
  assert.equal(g2.result, 'win');
  assert.equal(g2.matchedOpeningId, 'italian-game');

  const weaknesses = analyzeChessComOpenings([g1, g2]);
  assert.equal(weaknesses.length, 2);
  assert.equal(weaknesses[0].openingName, 'Sicilian Defense');
  assert.equal(weaknesses[0].losses, 1);
  assert.equal(weaknesses[0].scoreRate, 0);
  assert.equal(weaknesses[0].sampleOpponent, 'OpponentA');
});
