import React, { useState } from 'react';
import { ExternalLink, Link2, Loader2, RefreshCw, Unlink } from 'lucide-react';
import { useProgress } from '../context/ProgressContext';
import { cn } from '../lib/utils';

interface ChessComConnectCardProps {
  compact?: boolean;
}

const TIME_CLASS_LABELS = [
  { key: 'rapid', label: 'Rapid' },
  { key: 'blitz', label: 'Blitz' },
  { key: 'bullet', label: 'Bullet' },
  { key: 'daily', label: 'Daily' },
] as const;

/**
 * Reusable Chess.com handle linker showing synced ratings, W/L/D stats, and Sparring ELO target.
 */
export const ChessComConnectCard: React.FC<ChessComConnectCardProps> = ({ compact = false }) => {
  const { progress, syncChessComProfile, disconnectChessCom } = useProgress();
  const chessCom = progress.chessCom ?? null;

  const [usernameInput, setUsernameInput] = useState(chessCom?.username ?? '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSync = async (target?: string) => {
    const raw = (target ?? usernameInput).trim();
    if (!raw) {
      setError('Enter a Chess.com username first.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const snapshot = await syncChessComProfile(raw);
      setUsernameInput(snapshot.username);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sync Chess.com account.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={cn('glass-panel rounded-2xl', compact ? 'p-5' : 'p-6')}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          {chessCom?.avatarUrl ? (
            <img
              src={chessCom.avatarUrl}
              alt={`${chessCom.username} Chess.com avatar`}
              className="h-11 w-11 rounded-xl border border-stone-200 object-cover dark:border-slate-700"
            />
          ) : (
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-emerald-700/30 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
              <Link2 className="h-5 w-5" />
            </div>
          )}
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-base font-bold text-stone-950 dark:text-white">
                Chess.com Profile Sync
              </h2>
              {chessCom?.title && (
                <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-700 dark:text-amber-300">
                  {chessCom.title}
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-stone-500 dark:text-slate-400">
              {chessCom
                ? `Linked @${chessCom.username} · ${chessCom.recentGames.length} recent games scanned · Spar ELO auto-set to ${chessCom.recommendedSparElo}`
                : 'Connect your public Chess.com username to sync ratings, auto-match Stockfish ELO, and scan weak openings.'}
            </p>
          </div>
        </div>

        {chessCom && (
          <div className="flex items-center gap-2">
            <a
              href={chessCom.profileUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:border-stone-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            >
              Profile
              <ExternalLink className="h-3 w-3" />
            </a>
            <button
              type="button"
              disabled={loading}
              onClick={() => void handleSync(chessCom.username)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700/35 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300"
            >
              {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
              Refresh
            </button>
            <button
              type="button"
              onClick={disconnectChessCom}
              className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-2.5 py-1.5 text-xs font-medium text-stone-500 hover:border-rose-400 hover:text-rose-600 dark:border-slate-700 dark:text-slate-400"
            >
              <Unlink className="h-3.5 w-3.5" />
              Unlink
            </button>
          </div>
        )}
      </div>

      {/* Connect / Change Username Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleSync();
        }}
        className="mt-4 flex flex-wrap gap-2"
      >
        <input
          type="text"
          value={usernameInput}
          onChange={(e) => setUsernameInput(e.target.value)}
          placeholder="Chess.com username or profile URL (e.g. hikaru)"
          aria-label="Chess.com username"
          className="min-w-[220px] flex-1 rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs text-stone-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
        />
        <button
          type="submit"
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-xl bg-stone-950 px-4 py-2 text-xs font-semibold text-white hover:bg-stone-800 disabled:opacity-50 dark:bg-white dark:text-stone-950 dark:hover:bg-stone-200"
        >
          {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Link2 className="h-3.5 w-3.5" />}
          {loading ? 'Syncing...' : chessCom ? 'Switch Account' : 'Connect Chess.com'}
        </button>
      </form>

      {error && (
        <p className="mt-2.5 text-xs text-rose-600 dark:text-rose-400">{error}</p>
      )}

      {chessCom && (
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {TIME_CLASS_LABELS.map(({ key, label }) => {
            const cat = chessCom.ratings[key];
            const isPrimary = chessCom.primaryTimeClass === key;
            return (
              <div
                key={key}
                className={cn(
                  'rounded-xl border p-3',
                  isPrimary
                    ? 'border-emerald-700/40 bg-emerald-50/70 dark:border-emerald-500/40 dark:bg-emerald-500/10'
                    : 'border-stone-200/80 bg-stone-50/70 dark:border-slate-800 dark:bg-slate-950/60'
                )}
              >
                <div className="flex items-center justify-between text-[11px] text-stone-500 dark:text-slate-400">
                  <span>{label}</span>
                  {isPrimary && (
                    <span className="font-mono text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                      PRIMARY
                    </span>
                  )}
                </div>
                <div className="mt-1 font-display text-xl font-bold tabular-nums text-stone-950 dark:text-white">
                  {cat ? cat.rating : '—'}
                </div>
                <div className="mt-0.5 font-mono text-[10px] tabular-nums text-stone-500 dark:text-slate-400">
                  {cat ? `${cat.wins}W · ${cat.losses}L · ${cat.draws}D` : 'No rated games'}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
