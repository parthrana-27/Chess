import type { ChessComSyncSnapshot } from './chessCom.ts';

export type SideColor = 'white' | 'black';
export type DifficultyLevel = 'Beginner' | 'Intermediate' | 'Advanced';
export type PlayingStyle = 'Aggressive' | 'Positional' | 'Tactical' | 'Defensive';
export type OpeningFamily = '1.e4' | '1.d4' | 'Flank';
export type BoardTheme = 'obsidian' | 'emerald' | 'walnut' | 'slate';

export type AppView =
  | 'landing'
  | 'overview'
  | 'explorer'
  | 'workspace'
  | 'training'
  | 'traps'
  | 'repertoire'
  | 'review'
  | 'coach'
  | 'statistics'
  | 'settings';

export type TrainingMode = 'guided' | 'memorize' | 'guess' | 'spaced' | 'spar';

export interface BoardArrow {
  from: string;
  to: string;
  color?: 'emerald' | 'violet' | 'cyan' | 'amber' | 'rose';
}

export interface MoveNode {
  id: string;
  san: string;
  explanation: string;
  tag?: string;
  arrows?: BoardArrow[];
  highlights?: string[];
  children?: MoveNode[];
}

export interface MistakeTrap {
  title: string;
  badMove: string;
  punishment: string;
  explanation: string;
}

export interface OpeningData {
  id: string;
  name: string;
  eco: string;
  family: OpeningFamily;
  color: SideColor;
  difficulty: DifficultyLevel;
  style: PlayingStyle;
  startingMoves: string[];
  tagline: string;
  overview: string;
  history: string;
  objectives: string[];
  strengths: string[];
  weaknesses: string[];
  recommendedLevel: string;
  recommendedContinuation: string;
  commonMistakes: MistakeTrap[];
  tree: MoveNode[];
}

export interface TrapStep {
  san: string;
  explanation: string;
  isPlayerMove: boolean;
  hint?: string;
  arrows?: BoardArrow[];
}

export interface OpeningTrap {
  id: string;
  name: string;
  openingId: string;
  openingName: string;
  eco: string;
  color: SideColor;
  difficulty: DifficultyLevel;
  tagline: string;
  keyIdea: string;
  xpReward: number;
  steps: TrapStep[];
}

export interface EngineEvaluation {
  centipawns: number;
  mateIn: number | null;
  bestMoveSan: string;
  bestMoveFrom: string;
  bestMoveTo: string;
  pv: string[];
  depth: number;
  summary: string;
}

export interface StockfishCandidateLine {
  multipv: number;
  centipawns: number;
  mateIn: number | null;
  scoreLabel: string;
  bestMoveSan: string;
  bestMoveFrom: string;
  bestMoveTo: string;
  pv: string[];
  depth: number;
}

export interface StockfishEvaluation extends EngineEvaluation {
  engine: 'Stockfish 19' | 'Local Heuristic';
  topLines: StockfishCandidateLine[];
}

export interface RepertoireLine {
  id: string;
  ownerId: string;
  name: string;
  color: SideColor;
  eco: string;
  openingId: string;
  pgn: string;
  moves: string[];
  notes: string;
  masteryScore: number;
  reviewCount: number;
  mistakeCount: number;
  nextReviewAt: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface OpeningMasteryRecord {
  openingId: string;
  masteryPercent: number;
  sessionsCompleted: number;
  correctMoves: number;
  totalMoves: number;
  easeFactor: number;
  intervalDays: number;
  nextReviewDate: string;
  weakMoveIndices: number[];
}

export interface TrainingSessionRecord {
  id: string;
  openingId: string;
  openingName: string;
  mode: TrainingMode | 'trap';
  color: SideColor;
  accuracy: number;
  correctMoves: number;
  totalMoves: number;
  xpEarned: number;
  dateKey: string;
  timestampIso: string;
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  xpBonus: number;
}

export interface UserProgressState {
  displayName: string;
  xp: number;
  level: number;
  currentStreak: number;
  longestStreak: number;
  lastTrainedDate: string;
  totalSessions: number;
  totalMovesAttempted: number;
  totalMovesCorrect: number;
  bookmarkedOpeningIds: string[];
  unlockedAchievementIds: string[];
  boardTheme: BoardTheme;
  soundEnabled: boolean;
  mastery: Record<string, OpeningMasteryRecord>;
  repertoires: RepertoireLine[];
  sessions: TrainingSessionRecord[];
  solvedTrapIds: string[];
  chessCom?: ChessComSyncSnapshot | null;
}
