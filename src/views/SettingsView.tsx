import React, { useState } from 'react';
import { Keyboard, LogIn, LogOut, Moon, Sun, Volume2, VolumeX } from 'lucide-react';
import type { BoardTheme } from '../chess/types';
import { InteractiveChessboard } from '../components/InteractiveChessboard';
import { ChessComConnectCard } from '../components/ChessComConnectCard';
import { useProgress } from '../context/ProgressContext';
import { cn, getThemeTransitionOrigin } from '../lib/utils';

const BOARD_THEMES: Array<{ id: BoardTheme; label: string; desc: string }> = [
  { id: 'obsidian', label: 'Midnight Obsidian', desc: 'Deep slate & midnight navy tournament contrast' },
  { id: 'emerald', label: 'Emerald Club', desc: 'Classic green & ivory club board feel' },
  { id: 'walnut', label: 'Grandmaster Walnut', desc: 'Warm wooden championship board palette' },
  { id: 'slate', label: 'Stealth Slate', desc: 'Minimalist high-contrast monochrome slate' },
];

const PREVIEW_FEN = 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3';

export const SettingsView: React.FC = () => {
  const {
    user,
    progress,
    darkMode,
    setDarkMode,
    updateSettings,
    signIn,
    signOut,
    syncNotice,
  } = useProgress();
  const [nameInput, setNameInput] = useState(progress.displayName);

  return (
    <div className="mx-auto max-w-4xl px-6 py-8 lg:px-10">
      <div className="mb-8">
        <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
          Settings & Preferences
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Customize your board appearance, sound effects, profile, and cloud account sync.
        </p>
      </div>

      <div className="space-y-6">
        {/* Account & Cloud Sync */}
        <section className="glass-panel rounded-2xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Account & Cloud Sync
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {user
                  ? `Signed in as ${user.displayName || user.email}. Your repertoires, mastery, and streaks sync automatically.`
                  : 'Sign in with Google to save your repertoires, streaks, and mastery across devices.'}
              </p>
            </div>
            {user ? (
              <button
                type="button"
                onClick={() => void signOut()}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:border-rose-400 hover:text-rose-500 dark:border-slate-700 dark:text-slate-200"
              >
                <LogOut className="h-4 w-4" />
                Sign Out
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void signIn()}
                className="inline-flex items-center gap-2 rounded-xl bg-stone-950 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-stone-800 dark:bg-white dark:text-stone-950"
              >
                <LogIn className="h-4 w-4" />
                Sign in with Google
              </button>
            )}
          </div>
          {syncNotice && <p className="mt-2 text-xs text-amber-500">{syncNotice}</p>}

          <div className="mt-5 border-t border-slate-200/70 pt-4 dark:border-slate-800/80">
            <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
              Display Name
            </label>
            <div className="flex max-w-md gap-2">
              <input
                type="text"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                maxLength={80}
                className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
              <button
                type="button"
                onClick={() => {
                  if (nameInput.trim()) updateSettings({ displayName: nameInput.trim() });
                }}
                className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
              >
                Save
              </button>
            </div>
          </div>
        </section>

        {/* Chess.com Public Profile Sync */}
        <ChessComConnectCard />

        {/* Interface Theme & Audio */}
        <section className="glass-panel grid gap-4 rounded-2xl p-6 sm:grid-cols-2">
          <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200/80 p-4 dark:border-slate-800">
            <div>
              <div className="font-display text-sm font-bold text-slate-900 dark:text-white">
                Interface Theme
              </div>
              <p className="text-xs text-stone-500 dark:text-slate-400">
                {darkMode ? 'Dark Obsidian Mode' : 'Editorial White Mode'}
              </p>
            </div>
            <button
              type="button"
              onClick={(e) => setDarkMode(!darkMode, getThemeTransitionOrigin(e))}
              className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-xs font-semibold text-stone-800 transition-transform duration-300 hover:border-stone-400 active:scale-95 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              {darkMode ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-stone-700" />}
              {darkMode ? 'Light' : 'Dark'}
            </button>
          </div>

          <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200/80 p-4 dark:border-slate-800">
            <div>
              <div className="font-display text-sm font-bold text-slate-900 dark:text-white">
                Chess Sound Effects
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Tactile move, capture, check, and completion tones
              </p>
            </div>
            <button
              type="button"
              onClick={() => updateSettings({ soundEnabled: !progress.soundEnabled })}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors',
                progress.soundEnabled
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400'
              )}
            >
              {progress.soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
              {progress.soundEnabled ? 'On' : 'Muted'}
            </button>
          </div>
        </section>

        {/* Board Theme Picker */}
        <section className="glass-panel rounded-2xl p-6">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Chessboard Palette
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Applies across the Explorer, Analysis Workspace, Training Arena, and Repertoire Builder.
          </p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {BOARD_THEMES.map((bt) => {
              const active = progress.boardTheme === bt.id;
              return (
                <button
                  key={bt.id}
                  type="button"
                  onClick={() => updateSettings({ boardTheme: bt.id })}
                  className={cn(
                    'rounded-xl border p-3 text-left transition-all',
                    active
                      ? 'border-emerald-800 bg-emerald-50/70 dark:border-emerald-500 dark:bg-emerald-500/10'
                      : 'border-stone-200/90 hover:border-stone-400 dark:border-slate-800 dark:hover:border-slate-700'
                  )}
                >
                  <InteractiveChessboard fen={PREVIEW_FEN} interactive={false} mini theme={bt.id} />
                  <div className="mt-2.5 font-display text-xs font-semibold text-stone-950 dark:text-white">
                    {bt.label}
                  </div>
                  <p className="mt-0.5 text-[11px] text-stone-500 dark:text-slate-400">{bt.desc}</p>
                </button>
              );
            })}
          </div>
        </section>

        {/* Keyboard Shortcuts */}
        <section className="glass-panel rounded-2xl p-6">
          <h2 className="mb-3 inline-flex items-center gap-2 font-display text-base font-semibold text-stone-950 dark:text-white">
            <Keyboard className="h-4 w-4 text-emerald-800 dark:text-emerald-400" />
            Keyboard Shortcuts
          </h2>
          <div className="grid gap-2 text-xs sm:grid-cols-2">
            {[
              ['← / →', 'Previous / Next move in Analysis Workspace'],
              ['F', 'Flip chessboard perspective'],
              ['/', 'Focus Global Opening Search'],
              ['G then E', 'Jump to Opening Explorer'],
              ['G then T', 'Jump to Training Arena'],
              ['G then D', 'Jump to Dashboard Overview'],
            ].map(([keys, desc]) => (
              <div
                key={keys}
                className="flex items-center justify-between rounded-lg border border-slate-200/70 px-3 py-2 dark:border-slate-800"
              >
                <span className="text-slate-600 dark:text-slate-300">{desc}</span>
                <kbd className="rounded bg-slate-200 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-800 dark:bg-slate-800 dark:text-emerald-300">
                  {keys}
                </kbd>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
