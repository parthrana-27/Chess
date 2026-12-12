import React, { useMemo } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Chess } from 'chess.js';
import {
  ArrowRight,
  Award,
  Brain,
  FileSearch,
  Flame,
  Play,
  Swords,
  Target,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import type { ChessComOpeningWeakness } from '../chess/chessCom';
import { OPENINGS } from '../chess/openings';
import { ACHIEVEMENTS, calculateLevelFromXp } from '../chess/evaluator';
import type { OpeningData, SideColor } from '../chess/types';
import { ChessComConnectCard } from '../components/ChessComConnectCard';
import { useProgress } from '../context/ProgressContext';
import { cn } from '../lib/utils';
import type { CoachPositionContext } from './CoachView';

interface DashboardViewProps {
  mode: 'overview' | 'statistics';
  onSelectOpening: (opening: OpeningData, target: 'workspace' | 'training') => void;
  onNavigateTraining: () => void;
  onDrillWeakness?: (weakness: ChessComOpeningWeakness) => void;
  onReviewGame?: (pgn: string, orientation: SideColor) => void;
  onAskCoach?: (context: CoachPositionContext) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  mode,
  onSelectOpening,
  onNavigateTraining,
  onDrillWeakness,
  onReviewGame,
  onAskCoach,
}) => {
  const { progress, darkMode } = useProgress();

  const levelInfo = useMemo(() => calculateLevelFromXp(progress.xp), [progress.xp]);
  const overallAccuracy =
    progress.totalMovesAttempted > 0
      ? Math.round((progress.totalMovesCorrect / progress.totalMovesAttempted) * 100)
      : 0;

  const openingsMasteredCount = useMemo(
    () => Object.values(progress.mastery).filter((m) => m.masteryPercent >= 80).length,
    [progress.mastery]
  );

  // Radar chart by Playing Style
  const radarData = useMemo(() => {
    const styles = ['Aggressive', 'Positional', 'Tactical', 'Defensive'] as const;
    return styles.map((style) => {
      const ops = OPENINGS.filter((o) => o.style === style);
      const scores = ops.map((o) => progress.mastery[o.id]?.masteryPercent ?? 18);
      const avg = Math.round(scores.reduce((a, b) => a + b, 0) / Math.max(1, scores.length));
      return { style, mastery: avg };
    });
  }, [progress.mastery]);

  // Accuracy progress chart from sessions (oldest -> newest)
  const progressChartData = useMemo(() => {
    const reversed = [...progress.sessions].slice(0, 12).reverse();
    return reversed.map((s, idx) => ({
      label: `#${idx + 1}`,
      opening: s.openingName,
      accuracy: s.accuracy,
      xp: s.xpEarned,
    }));
  }, [progress.sessions]);

  // 8-week (56-day) activity heatmap
  const heatmapDays = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of progress.sessions) {
      counts.set(s.dateKey, (counts.get(s.dateKey) ?? 0) + 1);
    }
    const days: Array<{ dateKey: string; count: number; label: string }> = [];
    for (let i = 55; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      days.push({
        dateKey: key,
        count: counts.get(key) ?? 0,
        label: d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
      });
    }
    return days;
  }, [progress.sessions]);

  // Continue learning & weakness recommendations
  const continueLearning = useMemo(() => {
    return OPENINGS.filter((o) => (progress.mastery[o.id]?.sessionsCompleted ?? 0) > 0)
      .sort(
        (a, b) =>
          (progress.mastery[a.id]?.masteryPercent ?? 0) -
          (progress.mastery[b.id]?.masteryPercent ?? 0)
      )
      .slice(0, 3);
  }, [progress.mastery]);

  const weakRecommendations = useMemo(() => {
    return OPENINGS.slice()
      .sort(
        (a, b) =>
          (progress.mastery[a.id]?.masteryPercent ?? 0) -
          (progress.mastery[b.id]?.masteryPercent ?? 0)
      )
      .slice(0, 4);
  }, [progress.mastery]);

  const whiteCount = progress.repertoires.filter((r) => r.color === 'white').length;
  const blackCount = progress.repertoires.filter((r) => r.color === 'black').length;

  return (
    <div className="mx-auto max-w-7xl px-6 py-8 lg:px-10">
      {/* Header + Level Bar */}
      <div className="mb-8 flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="font-mono text-xs font-medium text-emerald-800 dark:text-emerald-400">
            {mode === 'overview' ? 'PERSONALIZED DASHBOARD' : 'PERFORMANCE ANALYTICS'}
          </p>
          <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-stone-950 dark:text-white">
            {mode === 'overview' ? `Welcome back, ${progress.displayName}` : 'Training Statistics & Mastery'}
          </h1>
        </div>

        {/* Compact XP & Level Progress */}
        <div className="glass-panel min-w-[260px] rounded-2xl px-4 py-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-display font-semibold text-stone-950 dark:text-white">
              Level {levelInfo.level}
            </span>
            <span className="font-mono tabular-nums text-emerald-800 dark:text-emerald-400">
              {progress.xp} XP
            </span>
          </div>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-stone-200 dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-emerald-800 dark:bg-emerald-500"
              style={{ width: `${levelInfo.progressPercent}%` }}
            />
          </div>
          <p className="mt-1 text-[11px] font-mono tabular-nums text-stone-500 dark:text-slate-400">
            {levelInfo.currentLevelXp} / {levelInfo.nextLevelXp} XP to Level {levelInfo.level + 1}
          </p>
        </div>
      </div>

      {/* Focused Key Performance Row */}
      <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="glass-panel rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs text-stone-500 dark:text-slate-400">
            <span>Openings Mastered</span>
            <Trophy className="h-4 w-4 text-emerald-800 dark:text-emerald-400" />
          </div>
          <div className="mt-2 font-display text-3xl font-semibold tabular-nums text-stone-950 dark:text-white">
            {openingsMasteredCount} <span className="text-base font-normal text-stone-400">/ {OPENINGS.length}</span>
          </div>
          <p className="mt-1 text-xs text-stone-500 dark:text-slate-400">
            ≥80% accuracy threshold
          </p>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs text-stone-500 dark:text-slate-400">
            <span>Current Streak</span>
            <Flame className="h-4 w-4 text-amber-700 dark:text-amber-400" />
          </div>
          <div className="mt-2 font-display text-3xl font-semibold tabular-nums text-stone-950 dark:text-white">
            {progress.currentStreak} <span className="text-base font-normal text-stone-400">days</span>
          </div>
          <p className="mt-1 text-xs text-stone-500 dark:text-slate-400">
            Best streak: {progress.longestStreak} days
          </p>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs text-stone-500 dark:text-slate-400">
            <span>Move Accuracy</span>
            <Target className="h-4 w-4 text-stone-700 dark:text-slate-300" />
          </div>
          <div className="mt-2 font-display text-3xl font-semibold tabular-nums text-stone-950 dark:text-white">
            {overallAccuracy}%
          </div>
          <p className="mt-1 font-mono text-xs tabular-nums text-stone-500 dark:text-slate-400">
            {progress.totalMovesCorrect} / {progress.totalMovesAttempted} moves
          </p>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs text-stone-500 dark:text-slate-400">
            <span>Training Sessions</span>
            <TrendingUp className="h-4 w-4 text-stone-700 dark:text-slate-300" />
          </div>
          <div className="mt-2 font-display text-3xl font-semibold tabular-nums text-stone-950 dark:text-white">
            {progress.totalSessions}
          </div>
          <p className="mt-1 text-xs text-stone-500 dark:text-slate-400">
            {whiteCount} White · {blackCount} Black repertoire lines
          </p>
        </div>
      </div>

      {/* Chess.com Profile Sync + Opening Weakness Finder */}
      <div className="mb-8 space-y-6">
        <ChessComConnectCard compact />

        {progress.chessCom && progress.chessCom.openingWeaknesses.length > 0 && (
          <div className="glass-panel rounded-2xl p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold text-stone-950 dark:text-white">
                  Chess.com Opening Weakness Finder
                </h2>
                <p className="mt-0.5 text-xs text-stone-500 dark:text-slate-400">
                  Lowest-scoring openings from @{progress.chessCom.username}’s last{' '}
                  {progress.chessCom.recentGames.length} standard games — ranked for targeted auto-drills
                </p>
              </div>
              <span className="rounded-lg border border-emerald-700/30 bg-emerald-50 px-2.5 py-1 font-mono text-[11px] font-semibold text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300">
                Spar Target: {progress.chessCom.recommendedSparElo} ELO
              </span>
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              {progress.chessCom.openingWeaknesses.slice(0, 4).map((w) => {
                const handleCoachFromWeakness = () => {
                  if (!onAskCoach) return;
                  const c = new Chess();
                  for (const san of w.sampleMoves) {
                    if (!c.move(san)) break;
                  }
                  onAskCoach({
                    openingName: `${w.openingName} (Chess.com ${w.scoreRate}% score)`,
                    eco: w.eco,
                    fen: c.fen(),
                    moveHistory: w.sampleMoves,
                    evalSummary: `Chess.com record: ${w.wins}W-${w.losses}L-${w.draws}D as ${w.color}`,
                    bestMove: '',
                    pvLine: w.sampleMoves.join(' '),
                  });
                };

                return (
                  <div
                    key={w.key}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-stone-200/90 bg-white/75 p-3.5 dark:border-slate-800 dark:bg-slate-950/60"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[11px] font-bold text-emerald-800 dark:text-emerald-400">
                            {w.eco}
                          </span>
                          <span className="rounded bg-stone-200/80 px-1.5 py-0.5 font-mono text-[10px] uppercase text-stone-700 dark:bg-slate-800 dark:text-slate-300">
                            {w.color}
                          </span>
                        </div>
                        <div className="mt-1 font-display text-sm font-semibold text-stone-950 dark:text-white">
                          {w.openingName}
                        </div>
                      </div>
                      <div className="text-right">
                        <div
                          className={cn(
                            'font-mono text-sm font-bold tabular-nums',
                            w.scoreRate < 45
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-amber-700 dark:text-amber-300'
                          )}
                        >
                          {w.scoreRate}% score
                        </div>
                        <div className="font-mono text-[10px] text-stone-500 dark:text-slate-400">
                          {w.wins}W · {w.losses}L · {w.draws}D
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 border-t border-stone-200/70 pt-2.5 dark:border-slate-800/80">
                      {onDrillWeakness && (
                        <button
                          type="button"
                          onClick={() => onDrillWeakness(w)}
                          className="inline-flex items-center gap-1 rounded-lg bg-stone-950 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-stone-800 dark:bg-white dark:text-stone-950"
                        >
                          <Swords className="h-3.5 w-3.5" />
                          Auto-Drill
                        </button>
                      )}
                      {onReviewGame && (
                        <button
                          type="button"
                          onClick={() => onReviewGame(w.sampleGamePgn, w.color)}
                          className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:border-stone-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                        >
                          <FileSearch className="h-3.5 w-3.5" />
                          Review Loss
                        </button>
                      )}
                      {onAskCoach && (
                        <button
                          type="button"
                          onClick={handleCoachFromWeakness}
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-700/35 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300"
                        >
                          <Brain className="h-3.5 w-3.5" />
                          Fix w/ Coach
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Charts Row: Accuracy Trend + Mastery Radar */}
      <div className="mb-8 grid gap-6 lg:grid-cols-12">
        <div className="glass-panel rounded-2xl p-5 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-semibold text-stone-950 dark:text-white">
                Accuracy & XP Progression
              </h2>
              <p className="text-xs text-stone-500 dark:text-slate-400">
                Session-by-session move accuracy across recent drills
              </p>
            </div>
            <button
              type="button"
              onClick={onNavigateTraining}
              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800 hover:text-emerald-700 dark:text-emerald-400"
            >
              Start Drill <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={progressChartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id="accGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={darkMode ? '#34D399' : '#166534'} stopOpacity={0.28} />
                    <stop offset="95%" stopColor={darkMode ? '#34D399' : '#166534'} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke={darkMode ? 'rgba(148,163,184,0.14)' : 'rgba(120,113,108,0.14)'}
                />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: darkMode ? '#94A3B8' : '#78716C' }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: darkMode ? '#94A3B8' : '#78716C' }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: darkMode ? '#141923' : '#FFFFFF',
                    borderColor: darkMode ? 'rgba(148,163,184,0.2)' : '#E7E5E0',
                    borderRadius: '10px',
                    fontSize: '12px',
                    color: darkMode ? '#F8FAFC' : '#1C1917',
                    boxShadow: '0 4px 12px rgba(20,20,19,0.08)',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="accuracy"
                  name="Accuracy %"
                  stroke={darkMode ? '#34D399' : '#166534'}
                  strokeWidth={2.25}
                  fill="url(#accGrad)"
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-5 lg:col-span-5">
          <div className="mb-4">
            <h2 className="font-display text-base font-semibold text-stone-950 dark:text-white">
              Opening Mastery Radar
            </h2>
            <p className="text-xs text-stone-500 dark:text-slate-400">
              Average proficiency across playing styles
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={radarData}>
                <PolarGrid stroke={darkMode ? 'rgba(148,163,184,0.18)' : 'rgba(120,113,108,0.2)'} />
                <PolarAngleAxis dataKey="style" tick={{ fontSize: 11, fill: darkMode ? '#94A3B8' : '#57534E' }} />
                <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
                <Radar
                  name="Mastery %"
                  dataKey="mastery"
                  stroke={darkMode ? '#D97706' : '#9A5B25'}
                  fill={darkMode ? '#D97706' : '#9A5B25'}
                  fillOpacity={0.22}
                  strokeWidth={2}
                  isAnimationActive={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: darkMode ? '#141923' : '#FFFFFF',
                    borderColor: darkMode ? 'rgba(148,163,184,0.2)' : '#E7E5E0',
                    borderRadius: '10px',
                    fontSize: '12px',
                    color: darkMode ? '#F8FAFC' : '#1C1917',
                    boxShadow: '0 4px 12px rgba(20,20,19,0.08)',
                  }}
                />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Weekly Activity Heatmap */}
      <div className="glass-panel mb-8 rounded-2xl p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-semibold text-stone-950 dark:text-white">
              Weekly Activity Heatmap (Last 8 Weeks)
            </h2>
            <p className="text-xs text-stone-500 dark:text-slate-400">
              Daily training intensity across your opening drills and traps
            </p>
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-stone-500 dark:text-slate-400">
            <span>Less</span>
            <span className="h-3 w-3 rounded-sm bg-stone-200 dark:bg-slate-800" />
            <span className="h-3 w-3 rounded-sm bg-emerald-800/30 dark:bg-emerald-500/35" />
            <span className="h-3 w-3 rounded-sm bg-emerald-800/65 dark:bg-emerald-500/70" />
            <span className="h-3 w-3 rounded-sm bg-emerald-800 dark:bg-emerald-400" />
            <span>More</span>
          </div>
        </div>

        <div className="grid grid-cols-14 gap-1.5 sm:grid-cols-28">
          {heatmapDays.map((day) => (
            <div
              key={day.dateKey}
              title={`${day.label}: ${day.count} session${day.count === 1 ? '' : 's'}`}
              className={cn(
                'aspect-square rounded-sm transition-colors',
                day.count === 0
                  ? 'bg-stone-200/80 dark:bg-slate-800/80'
                  : day.count === 1
                    ? 'bg-emerald-800/35 dark:bg-emerald-500/40'
                    : day.count === 2
                      ? 'bg-emerald-800/70 dark:bg-emerald-500/75'
                      : 'bg-emerald-800 dark:bg-emerald-400'
              )}
            />
          ))}
        </div>
      </div>

      {/* Bottom Grid: Continue Learning + Recommended Weaknesses / Session Log */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="glass-panel rounded-2xl p-5 lg:col-span-6">
          <h2 className="font-display text-base font-semibold text-stone-950 dark:text-white">
            {mode === 'overview' ? 'Continue Learning' : 'Recent Training Sessions'}
          </h2>
          <div className="mt-4 space-y-3">
            {mode === 'overview'
              ? continueLearning.map((op) => {
                  const m = progress.mastery[op.id];
                  return (
                    <div
                      key={op.id}
                      className="flex items-center justify-between gap-4 rounded-xl border border-stone-200/90 p-3.5 dark:border-slate-800"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="font-display text-sm font-semibold text-stone-950 dark:text-white">
                          {op.name}
                        </div>
                        <p className="text-xs text-stone-500 dark:text-slate-400">
                          {op.eco} · {op.color === 'white' ? 'White' : 'Black'} · Mastery {m?.masteryPercent ?? 0}%
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onSelectOpening(op, 'training')}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-stone-950 px-3 py-1.5 text-xs font-semibold text-white hover:bg-stone-800 dark:bg-white dark:text-stone-950 dark:hover:bg-stone-200 whitespace-nowrap"
                      >
                        <Play className="h-3.5 w-3.5" />
                        Resume
                      </button>
                    </div>
                  );
                })
              : progress.sessions.slice(0, 6).map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between gap-4 rounded-xl border border-stone-200/90 px-3.5 py-2.5 text-xs dark:border-slate-800"
                  >
                    <div>
                      <div className="font-semibold text-stone-950 dark:text-white">{s.openingName}</div>
                      <div className="text-[11px] text-stone-500 dark:text-slate-400">
                        {s.dateKey} · <span className="capitalize">{s.mode}</span> · {s.color}
                      </div>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <div className="font-semibold text-emerald-800 dark:text-emerald-400">{s.accuracy}%</div>
                      <div className="text-[11px] text-amber-700 dark:text-amber-400">+{s.xpEarned} XP</div>
                    </div>
                  </div>
                ))}
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-5 lg:col-span-6">
          <h2 className="font-display text-base font-semibold text-stone-950 dark:text-white">
            Recommended Based on Weaknesses
          </h2>
          <p className="mt-0.5 text-xs text-stone-500 dark:text-slate-400">
            Openings with the lowest current mastery score in your profile
          </p>
          <div className="mt-4 space-y-2.5">
            {weakRecommendations.map((op) => {
              const mastery = progress.mastery[op.id]?.masteryPercent ?? 0;
              return (
                <div
                  key={op.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-stone-200/90 p-3 dark:border-slate-800"
                >
                  <div>
                    <div className="font-display text-sm font-semibold text-stone-950 dark:text-white">
                      {op.name}
                    </div>
                    <div className="text-xs text-stone-500 dark:text-slate-400">
                      <span className="font-mono text-emerald-800 dark:text-emerald-400">{op.eco}</span>
                      {' · '}
                      {op.style}
                      {' · '}
                      {mastery}% mastery
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectOpening(op, 'workspace')}
                      className="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:border-stone-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                    >
                      Study
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectOpening(op, 'training')}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-800/10 px-2.5 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-800/20 dark:bg-emerald-500/15 dark:text-emerald-300"
                    >
                      <Swords className="h-3.5 w-3.5" />
                      Drill
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Achievements Strip */}
      <div className="glass-panel mt-6 rounded-2xl p-5">
        <h2 className="mb-4 inline-flex items-center gap-2 font-display text-base font-semibold text-stone-950 dark:text-white">
          <Award className="h-4 w-4 text-amber-700 dark:text-amber-400" />
          Achievements ({progress.unlockedAchievementIds.length} / {ACHIEVEMENTS.length})
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {ACHIEVEMENTS.map((ach) => {
            const unlocked = progress.unlockedAchievementIds.includes(ach.id);
            return (
              <div
                key={ach.id}
                className={cn(
                  'rounded-xl border p-3.5 transition-colors',
                  unlocked
                    ? 'border-emerald-800/30 bg-emerald-50/70 dark:border-emerald-500/40 dark:bg-emerald-500/10'
                    : 'border-stone-200/80 opacity-65 dark:border-slate-800'
                )}
              >
                <div className="font-display text-xs font-semibold text-stone-950 dark:text-white">
                  {ach.title}
                </div>
                <p className="mt-1 text-[11px] leading-snug text-stone-600 dark:text-slate-400">
                  {ach.description}
                </p>
                <p className="mt-2 font-mono text-[11px] font-semibold text-emerald-800 dark:text-emerald-400">
                  {unlocked ? 'Unlocked' : `+${ach.xpBonus} XP`}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
