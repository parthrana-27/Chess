import { Chess } from 'chess.js';
import { OPENINGS } from './openings.ts';
import type { SideColor } from './types.ts';

export type ChessComTimeClass = 'rapid' | 'blitz' | 'bullet' | 'daily';

export interface ChessComRatingCategory {
  rating: number;
  bestRating?: number;
  wins: number;
  losses: number;
  draws: number;
}

export interface ChessComGameSummary {
  id: string;
  url: string;
  endTime: number;
  endTimeIso: string;
  timeClass: ChessComTimeClass;
  rated: boolean;
  userColor: SideColor;
  userRating: number;
  opponentUsername: string;
  opponentRating: number;
  result: 'win' | 'loss' | 'draw';
  resultDetail: string;
  eco: string;
  openingName: string;
  matchedOpeningId: string | null;
  openingMoves: string[];
  pgn: string;
}

export interface ChessComOpeningWeakness {
  key: string;
  eco: string;
  openingName: string;
  color: SideColor;
  games: number;
  wins: number;
  losses: number;
  draws: number;
  scoreRate: number;
  winRate: number;
  matchedOpeningId: string | null;
  sampleMoves: string[];
  sampleGamePgn: string;
  sampleOpponent: string;
}

export interface ChessComSyncSnapshot {
  username: string;
  displayName: string;
  avatarUrl?: string;
  title?: string;
  profileUrl: string;
  countryCode?: string;
  primaryTimeClass: ChessComTimeClass;
  primaryRating: number | null;
  recommendedSparElo: number;
  ratings: Partial<Record<ChessComTimeClass, ChessComRatingCategory>>;
  recentGames: ChessComGameSummary[];
  openingWeaknesses: ChessComOpeningWeakness[];
  syncedAtIso: string;
}

export interface RawChessComPlayerSide {
  username?: string;
  rating?: number;
  result?: string;
}

export interface RawChessComArchiveGame {
  url?: string;
  pgn?: string;
  time_class?: string;
  rated?: boolean;
  rules?: string;
  eco?: string;
  end_time?: number;
  white?: RawChessComPlayerSide;
  black?: RawChessComPlayerSide;
}

/**
 * Normalizes a Chess.com handle or profile URL to a lowercase API username.
 */
export function normalizeChessComUsername(raw: string): string {
  const trimmed = raw.trim();
  const urlMatch = trimmed.match(/chess\.com\/member\/([a-zA-Z0-9_-]+)/i);
  const handle = urlMatch ? urlMatch[1] : trimmed.replace(/^@+/, '');
  return handle.trim().toLowerCase();
}

/**
 * Validates Chess.com username format before network lookup.
 */
export function isValidChessComUsername(username: string): boolean {
  return /^[a-z0-9][a-z0-9_-]{1,38}[a-z0-9]$|^[a-z0-9]{2,3}$/i.test(username);
}

/**
 * Maps a Chess.com rating to Stockfish's valid UCI_Elo window (1320–2600).
 */
export function mapRatingToSparElo(rating: number | null | undefined): number {
  if (typeof rating !== 'number' || !Number.isFinite(rating) || rating <= 0) {
    return 1600;
  }
  return Math.max(1320, Math.min(2600, Math.round(rating)));
}

/**
 * Extracts a PGN tag header such as ECO, Opening, or ECOUrl.
 */
export function extractPgnHeader(pgn: string, headerName: string): string {
  const escaped = headerName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = pgn.match(new RegExp(`\\[${escaped}\\s+"([^"]*)"\\]`, 'i'));
  return match ? match[1].trim() : '';
}

/**
 * Converts a Chess.com ECO URL slug (e.g. "Sicilian-Defense-Open-2...Nc6") into a clean opening title.
 */
export function formatOpeningSlugFromUrl(ecoUrl: string): string {
  if (!ecoUrl) return '';
  const slugPart = ecoUrl.split('/openings/')[1] ?? ecoUrl;
  const cleanSlug = slugPart.split(/[?#]/)[0] ?? '';
  if (!cleanSlug) return '';

  const tokens = cleanSlug.split('-');
  const words: string[] = [];
  for (const token of tokens) {
    // Stop once Chess.com's URL appends move numbers like "2...Nc6" or "3.Bb5"
    if (/^\d+\./.test(token)) break;
    words.push(token);
  }
  const joined = words.join(' ').trim();
  return joined || cleanSlug.replace(/-/g, ' ').trim();
}

/**
 * Maps a Chess.com player result string into a normalized outcome.
 */
export function classifyChessComResult(rawResult: string | undefined): 'win' | 'loss' | 'draw' {
  const val = (rawResult ?? '').toLowerCase();
  if (val === 'win') return 'win';
  if (
    val === 'checkmated' ||
    val === 'timeout' ||
    val === 'resigned' ||
    val === 'abandoned' ||
    val === 'lose' ||
    val === 'kingofthehill' ||
    val === 'threecheck'
  ) {
    return 'loss';
  }
  return 'draw';
}

/**
 * Matches a game's moves, name, or ECO against OpeningIQ's curated 15-opening catalog.
 */
export function matchOpeningToCatalog(
  eco: string,
  openingName: string,
  moves: string[]
): string | null {
  let bestId: string | null = null;
  let bestPrefixLen = 0;

  for (const op of OPENINGS) {
    const line = op.startingMoves;
    let prefix = 0;
    while (prefix < line.length && prefix < moves.length && line[prefix] === moves[prefix]) {
      prefix++;
    }
    if (prefix >= 3 && prefix > bestPrefixLen) {
      bestPrefixLen = prefix;
      bestId = op.id;
    }
  }
  if (bestId) return bestId;

  const lowerName = openingName.toLowerCase();
  const byName = OPENINGS.find((op) => lowerName.includes(op.name.toLowerCase()));
  if (byName) return byName.id;

  const upperEco = eco.toUpperCase();
  const byEco = OPENINGS.find((op) => op.eco.toUpperCase() === upperEco);
  return byEco ? byEco.id : null;
}

function extractMovesFromPgn(pgn: string): string[] {
  const chess = new Chess();
  try {
    chess.loadPgn(pgn);
    return chess.history().slice(0, 200);
  } catch {
    return [];
  }
}

/**
 * Normalizes a raw Chess.com archive game JSON entry for a target player.
 */
export function normalizeArchiveGame(
  raw: RawChessComArchiveGame,
  targetUsername: string,
  indexFallback = 0
): ChessComGameSummary | null {
  if (raw.rules && raw.rules !== 'chess') return null;
  if (!raw.pgn || !raw.white || !raw.black) return null;

  const target = targetUsername.toLowerCase();
  const whiteUser = (raw.white.username ?? '').toLowerCase();
  const blackUser = (raw.black.username ?? '').toLowerCase();

  let userColor: SideColor;
  let userSide: RawChessComPlayerSide;
  let oppSide: RawChessComPlayerSide;

  if (whiteUser === target) {
    userColor = 'white';
    userSide = raw.white;
    oppSide = raw.black;
  } else if (blackUser === target) {
    userColor = 'black';
    userSide = raw.black;
    oppSide = raw.white;
  } else {
    return null;
  }

  const moves = extractMovesFromPgn(raw.pgn);
  if (moves.length === 0) return null;

  const ecoHeader = extractPgnHeader(raw.pgn, 'ECO');
  const ecoUrl = extractPgnHeader(raw.pgn, 'ECOUrl') || raw.eco || '';
  const openingHeader = extractPgnHeader(raw.pgn, 'Opening');
  const openingName =
    formatOpeningSlugFromUrl(ecoUrl) || openingHeader || (ecoHeader ? `Opening ${ecoHeader}` : 'Unclassified Opening');
  const eco = ecoHeader || 'A00';
  const matchedOpeningId = matchOpeningToCatalog(eco, openingName, moves);

  const rawTimeClass = (raw.time_class ?? 'rapid').toLowerCase();
  const timeClass: ChessComTimeClass =
    rawTimeClass === 'blitz' || rawTimeClass === 'bullet' || rawTimeClass === 'daily'
      ? rawTimeClass
      : 'rapid';

  const endTime = typeof raw.end_time === 'number' ? raw.end_time : Math.floor(Date.now() / 1000);
  const url = raw.url ?? '';
  const idMatch = url.match(/\/(\d+)(?:[?#].*)?$/);

  return {
    id: idMatch ? `cc-${idMatch[1]}` : `cc-${endTime}-${indexFallback}`,
    url,
    endTime,
    endTimeIso: new Date(endTime * 1000).toISOString(),
    timeClass,
    rated: raw.rated !== false,
    userColor,
    userRating: typeof userSide.rating === 'number' ? userSide.rating : 0,
    opponentUsername: oppSide.username ?? 'Opponent',
    opponentRating: typeof oppSide.rating === 'number' ? oppSide.rating : 0,
    result: classifyChessComResult(userSide.result),
    resultDetail: userSide.result ?? '',
    eco,
    openingName,
    matchedOpeningId,
    openingMoves: moves.slice(0, 10),
    pgn: raw.pgn,
  };
}

function readRatingCategory(
  rawSection: unknown
): ChessComRatingCategory | undefined {
  if (!rawSection || typeof rawSection !== 'object') return undefined;
  const obj = rawSection as Record<string, unknown>;
  const last = obj.last as Record<string, unknown> | undefined;
  const best = obj.best as Record<string, unknown> | undefined;
  const record = obj.record as Record<string, unknown> | undefined;

  const rating = typeof last?.rating === 'number' ? last.rating : null;
  if (rating === null) return undefined;

  return {
    rating,
    bestRating: typeof best?.rating === 'number' ? best.rating : undefined,
    wins: typeof record?.win === 'number' ? record.win : 0,
    losses: typeof record?.loss === 'number' ? record.loss : 0,
    draws: typeof record?.draw === 'number' ? record.draw : 0,
  };
}

/**
 * Extracts normalized Chess.com time-control ratings and picks the primary rating for Stockfish ELO matching.
 */
export function summarizeChessComRatings(statsJson: Record<string, unknown>): {
  ratings: Partial<Record<ChessComTimeClass, ChessComRatingCategory>>;
  primaryTimeClass: ChessComTimeClass;
  primaryRating: number | null;
  recommendedSparElo: number;
} {
  const ratings: Partial<Record<ChessComTimeClass, ChessComRatingCategory>> = {};
  const rapid = readRatingCategory(statsJson.chess_rapid);
  const blitz = readRatingCategory(statsJson.chess_blitz);
  const bullet = readRatingCategory(statsJson.chess_bullet);
  const daily = readRatingCategory(statsJson.chess_daily);

  if (rapid) ratings.rapid = rapid;
  if (blitz) ratings.blitz = blitz;
  if (bullet) ratings.bullet = bullet;
  if (daily) ratings.daily = daily;

  const candidates = (['rapid', 'blitz', 'bullet', 'daily'] as const)
    .map((tc) => ({ tc, data: ratings[tc] }))
    .filter((entry): entry is { tc: ChessComTimeClass; data: ChessComRatingCategory } => Boolean(entry.data));

  // Prefer rapid or whichever rated pool has substantial games
  candidates.sort((a, b) => {
    const gamesA = a.data.wins + a.data.losses + a.data.draws;
    const gamesB = b.data.wins + b.data.losses + b.data.draws;
    if (gamesB !== gamesA) return gamesB - gamesA;
    return b.data.rating - a.data.rating;
  });

  const primary = candidates[0];
  const primaryTimeClass: ChessComTimeClass = primary?.tc ?? 'rapid';
  const primaryRating = primary ? primary.data.rating : null;

  return {
    ratings,
    primaryTimeClass,
    primaryRating,
    recommendedSparElo: mapRatingToSparElo(primaryRating),
  };
}

function getCanonicalOpeningGroup(game: ChessComGameSummary): {
  groupKey: string;
  displayName: string;
  eco: string;
} {
  if (game.matchedOpeningId) {
    const matched = OPENINGS.find((o) => o.id === game.matchedOpeningId);
    if (matched) {
      return {
        groupKey: `${game.userColor}:catalog:${matched.id}`,
        displayName: matched.name,
        eco: matched.eco,
      };
    }
  }
  const baseWords = game.openingName.split(/\s+/).slice(0, 3).join(' ');
  return {
    groupKey: `${game.userColor}:${game.eco}:${baseWords.toLowerCase()}`,
    displayName: baseWords || game.openingName,
    eco: game.eco,
  };
}

/**
 * Aggregates recent Chess.com games by opening & color to rank the weakest lines to drill first.
 */
export function analyzeChessComOpenings(
  games: ChessComGameSummary[]
): ChessComOpeningWeakness[] {
  const buckets = new Map<
    string,
    {
      eco: string;
      openingName: string;
      color: SideColor;
      wins: number;
      losses: number;
      draws: number;
      matchedOpeningId: string | null;
      sampleGame: ChessComGameSummary;
      hasLossSample: boolean;
    }
  >();

  for (const game of games) {
    const { groupKey, displayName, eco } = getCanonicalOpeningGroup(game);
    const existing = buckets.get(groupKey);
    if (!existing) {
      buckets.set(groupKey, {
        eco,
        openingName: displayName,
        color: game.userColor,
        wins: game.result === 'win' ? 1 : 0,
        losses: game.result === 'loss' ? 1 : 0,
        draws: game.result === 'draw' ? 1 : 0,
        matchedOpeningId: game.matchedOpeningId,
        sampleGame: game,
        hasLossSample: game.result === 'loss',
      });
    } else {
      if (game.result === 'win') existing.wins++;
      else if (game.result === 'loss') existing.losses++;
      else existing.draws++;

      if (!existing.hasLossSample && game.result === 'loss') {
        existing.sampleGame = game;
        existing.hasLossSample = true;
      }
      if (!existing.matchedOpeningId && game.matchedOpeningId) {
        existing.matchedOpeningId = game.matchedOpeningId;
      }
    }
  }

  const list: ChessComOpeningWeakness[] = Array.from(buckets.entries()).map(([key, b]) => {
    const gamesCount = b.wins + b.losses + b.draws;
    const scoreRate = Math.round(((b.wins + b.draws * 0.5) / gamesCount) * 100);
    const winRate = Math.round((b.wins / gamesCount) * 100);
    return {
      key,
      eco: b.eco,
      openingName: b.openingName,
      color: b.color,
      games: gamesCount,
      wins: b.wins,
      losses: b.losses,
      draws: b.draws,
      scoreRate,
      winRate,
      matchedOpeningId: b.matchedOpeningId,
      sampleMoves: b.sampleGame.openingMoves,
      sampleGamePgn: b.sampleGame.pgn,
      sampleOpponent: b.sampleGame.opponentUsername,
    };
  });

  // Sort by lowest scoreRate among openings with >=2 games or actual losses first
  return list.sort((a, b) => {
    const aHasLoss = a.losses > 0 ? 1 : 0;
    const bHasLoss = b.losses > 0 ? 1 : 0;
    if (bHasLoss !== aHasLoss) return bHasLoss - aHasLoss;
    if (a.scoreRate !== b.scoreRate) return a.scoreRate - b.scoreRate;
    if (b.losses !== a.losses) return b.losses - a.losses;
    return b.games - a.games;
  });
}
