import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { Bookmark, BookOpen, Filter, RotateCcw, Search, Swords } from 'lucide-react';
import { OPENINGS } from '../chess/openings';
import { formatMovesToPgn, getFenFromMoves } from '../chess/evaluator';
import type {
  DifficultyLevel,
  OpeningData,
  OpeningFamily,
  PlayingStyle,
  SideColor,
} from '../chess/types';
import { InteractiveChessboard } from '../components/InteractiveChessboard';
import { useProgress } from '../context/ProgressContext';
import { cn } from '../lib/utils';

interface ExplorerViewProps {
  initialQuery?: string;
  onSelectOpening: (opening: OpeningData, target: 'workspace' | 'training') => void;
}

export const ExplorerView: React.FC<ExplorerViewProps> = ({
  initialQuery = '',
  onSelectOpening,
}) => {
  const { progress, toggleBookmark } = useProgress();
  const [search, setSearch] = useState(initialQuery);
  const [colorFilter, setColorFilter] = useState<'all' | SideColor>('all');
  const [difficultyFilter, setDifficultyFilter] = useState<'all' | DifficultyLevel>('all');
  const [styleFilter, setStyleFilter] = useState<'all' | PlayingStyle>('all');
  const [familyFilter, setFamilyFilter] = useState<'all' | OpeningFamily>('all');
  const [ecoPrefix, setEcoPrefix] = useState<'all' | 'A' | 'B' | 'C' | 'D' | 'E'>('all');
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return OPENINGS.filter((o) => {
      if (colorFilter !== 'all' && o.color !== colorFilter) return false;
      if (difficultyFilter !== 'all' && o.difficulty !== difficultyFilter) return false;
      if (styleFilter !== 'all' && o.style !== styleFilter) return false;
      if (familyFilter !== 'all' && o.family !== familyFilter) return false;
      if (ecoPrefix !== 'all' && !o.eco.startsWith(ecoPrefix)) return false;
      if (bookmarkedOnly && !progress.bookmarkedOpeningIds.includes(o.id)) return false;
      if (q) {
        const hay = `${o.name} ${o.eco} ${o.style} ${o.family} ${o.tagline} ${o.startingMoves.join(' ')}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    });
  }, [
    search,
    colorFilter,
    difficultyFilter,
    styleFilter,
    familyFilter,
    ecoPrefix,
    bookmarkedOnly,
    progress.bookmarkedOpeningIds,
  ]);

  const hasFilters =
    search.trim() !== '' ||
    colorFilter !== 'all' ||
    difficultyFilter !== 'all' ||
    styleFilter !== 'all' ||
    familyFilter !== 'all' ||
    ecoPrefix !== 'all' ||
    bookmarkedOnly;

  const resetFilters = () => {
    setSearch('');
    setColorFilter('all');
    setDifficultyFilter('all');
    setStyleFilter('all');
    setFamilyFilter('all');
    setEcoPrefix('all');
    setBookmarkedOnly(false);
  };

  return (
    <div className="mx-auto max-w-7xl px-6 py-8 lg:px-10">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Opening Explorer
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Browse all 15 verified chess openings by ECO code, color, tactical style, and opening family.
          </p>
        </div>
        <div className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
          Showing {filtered.length} of {OPENINGS.length} openings
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="glass-panel mb-8 rounded-2xl p-4">
        <div className="grid gap-3 md:grid-cols-12">
          <div className="relative md:col-span-5">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Search openings by name, ECO code, or moves"
              placeholder="Search Sicilian, B20, 1.d4, gambit..."
              className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none dark:border-slate-700/80 dark:bg-slate-950/70 dark:text-slate-100"
            />
          </div>

          {/* Color segmented filter */}
          <div className="flex items-center gap-1 rounded-xl bg-stone-100 p-1 md:col-span-3 dark:bg-slate-900/90">
            {(['all', 'white', 'black'] as const).map((side) => (
              <button
                key={side}
                type="button"
                onClick={() => setColorFilter(side)}
                className={cn(
                  'flex-1 rounded-lg px-2.5 py-1.5 text-xs font-medium capitalize transition-colors whitespace-nowrap',
                  colorFilter === side
                    ? 'bg-stone-950 text-white shadow-sm dark:bg-white dark:text-stone-950'
                    : 'text-stone-600 hover:text-stone-950 dark:text-slate-400 dark:hover:text-white'
                )}
              >
                {side === 'all' ? 'All Sides' : side}
              </button>
            ))}
          </div>

          {/* Style dropdown */}
          <div className="md:col-span-2">
            <select
              aria-label="Filter by playing style"
              value={styleFilter}
              onChange={(e) => setStyleFilter(e.target.value as 'all' | PlayingStyle)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-medium text-slate-800 focus:border-emerald-500 focus:outline-none dark:border-slate-700/80 dark:bg-slate-950/70 dark:text-slate-200"
            >
              <option value="all">All Styles</option>
              <option value="Aggressive">Aggressive</option>
              <option value="Positional">Positional</option>
              <option value="Tactical">Tactical</option>
              <option value="Defensive">Defensive</option>
            </select>
          </div>

          {/* Difficulty dropdown */}
          <div className="md:col-span-2">
            <select
              aria-label="Filter by difficulty"
              value={difficultyFilter}
              onChange={(e) => setDifficultyFilter(e.target.value as 'all' | DifficultyLevel)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-medium text-slate-800 focus:border-emerald-500 focus:outline-none dark:border-slate-700/80 dark:bg-slate-950/70 dark:text-slate-200"
            >
              <option value="all">All Levels</option>
              <option value="Beginner">Beginner</option>
              <option value="Intermediate">Intermediate</option>
              <option value="Advanced">Advanced</option>
            </select>
          </div>
        </div>

        {/* Second compact filter row: Family, ECO, Bookmarks */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/70 pt-3 dark:border-slate-800/80">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
              <Filter className="h-3.5 w-3.5" />
              Family:
            </span>
            {(['all', '1.e4', '1.d4', 'Flank'] as const).map((fam) => (
              <button
                key={fam}
                type="button"
                onClick={() => setFamilyFilter(fam)}
                className={cn(
                  'rounded-lg px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0',
                  familyFilter === fam
                    ? 'bg-stone-900 text-white dark:bg-white dark:text-stone-950'
                    : 'text-stone-600 hover:bg-stone-100 dark:text-slate-400 dark:hover:bg-slate-800'
                )}
              >
                {fam === 'all' ? 'All' : fam}
              </button>
            ))}

            <span className="ml-2 text-xs text-stone-500 dark:text-slate-400">ECO:</span>
            {(['all', 'A', 'B', 'C', 'D', 'E'] as const).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => setEcoPrefix(code)}
                className={cn(
                  'rounded-lg px-2 py-1 font-mono text-xs font-medium transition-colors whitespace-nowrap shrink-0',
                  ecoPrefix === code
                    ? 'bg-emerald-800/12 text-emerald-900 ring-1 ring-emerald-800/30 dark:bg-emerald-500/20 dark:text-emerald-300'
                    : 'text-stone-600 hover:bg-stone-100 dark:text-slate-400 dark:hover:bg-slate-800'
                )}
              >
                {code === 'all' ? 'All' : `${code}00`}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setBookmarkedOnly((b) => !b)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0',
                bookmarkedOnly
                  ? 'bg-emerald-800/12 text-emerald-900 ring-1 ring-emerald-800/30 dark:bg-emerald-500/15 dark:text-emerald-300'
                  : 'text-stone-600 hover:bg-stone-100 dark:text-slate-400 dark:hover:bg-slate-800'
              )}
            >
              <Bookmark className={cn('h-3.5 w-3.5', bookmarkedOnly && 'fill-current')} />
              Bookmarked ({progress.bookmarkedOpeningIds.length})
            </button>

            {hasFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 text-xs font-medium text-stone-500 hover:text-stone-950 dark:text-slate-400 dark:hover:text-white whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Empty State */}
      {filtered.length === 0 ? (
        <div className="glass-panel flex flex-col items-center justify-center rounded-2xl px-6 py-16 text-center">
          <Search className="mb-3 h-8 w-8 text-stone-400" />
          <h2 className="font-display text-lg font-semibold text-stone-950 dark:text-white">
            No matching openings found
          </h2>
          <p className="mt-1 max-w-md text-sm text-stone-500 dark:text-slate-400">
            Try clearing one of your active ECO, color, or playing style filters to see the full 15-opening library.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-5 rounded-xl bg-stone-950 px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-stone-800 dark:bg-white dark:text-stone-950"
          >
            Reset All Filters
          </button>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3" data-testid="opening-explorer-grid">
          {filtered.map((opening) => {
            const isBookmarked = progress.bookmarkedOpeningIds.includes(opening.id);
            const mastery = progress.mastery[opening.id]?.masteryPercent ?? 0;
            const fen = getFenFromMoves(opening.startingMoves.slice(0, 6));

            return (
              <motion.article
                key={opening.id}
                whileHover={{ y: -2 }}
                transition={{ duration: 0.16 }}
                className="glass-panel flex flex-col justify-between rounded-2xl p-4 transition-colors hover:border-stone-400 dark:hover:border-slate-600"
              >
                <div>
                  <div className="flex gap-4">
                    <button
                      type="button"
                      aria-label={`Open ${opening.name} analysis workspace`}
                      onClick={() => onSelectOpening(opening, 'workspace')}
                      className="w-32 shrink-0 overflow-hidden rounded-xl focus-visible:ring-2 focus-visible:ring-emerald-700"
                    >
                      <InteractiveChessboard
                        fen={fen}
                        orientation={opening.color}
                        interactive={false}
                        mini
                        theme={progress.boardTheme}
                      />
                    </button>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => onSelectOpening(opening, 'workspace')}
                          className="truncate text-left font-display text-base font-semibold text-stone-950 hover:text-emerald-800 dark:text-white dark:hover:text-emerald-400"
                        >
                          {opening.name}
                        </button>
                        <button
                          type="button"
                          aria-label={isBookmarked ? `Remove bookmark for ${opening.name}` : `Bookmark ${opening.name}`}
                          onClick={() => toggleBookmark(opening.id)}
                          className="shrink-0 rounded-md p-1 text-stone-400 transition-colors hover:text-emerald-800 dark:hover:text-emerald-400"
                        >
                          <Bookmark
                            className={cn(
                              'h-4 w-4',
                              isBookmarked && 'fill-emerald-800 text-emerald-800 dark:fill-emerald-400 dark:text-emerald-400'
                            )}
                          />
                        </button>
                      </div>

                      <div className="mt-1 text-xs text-stone-500 dark:text-slate-400">
                        <span className="font-mono font-semibold text-emerald-800 dark:text-emerald-400">
                          {opening.eco}
                        </span>
                        <span aria-hidden="true"> · </span>
                        <span>{opening.color === 'white' ? 'White' : 'Black'}</span>
                        <span aria-hidden="true"> · </span>
                        <span>{opening.style}</span>
                      </div>

                      <div className="mt-1 text-xs text-stone-500 dark:text-slate-400">
                        <span>{opening.difficulty}</span>
                        <span aria-hidden="true"> · </span>
                        <span className="font-mono">{opening.family}</span>
                      </div>

                      <p className="mt-2 truncate font-mono text-[11px] text-stone-700 dark:text-slate-300">
                        {formatMovesToPgn(opening.startingMoves.slice(0, 6))}
                      </p>
                    </div>
                  </div>

                  <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-stone-600 dark:text-slate-400">
                    {opening.tagline}
                  </p>
                </div>

                <div className="mt-4 border-t border-stone-200/80 pt-3 dark:border-slate-800/80">
                  <div className="mb-2.5 flex items-center justify-between text-[11px]">
                    <span className="text-stone-500 dark:text-slate-400">Mastery</span>
                    <span className="font-mono font-semibold tabular-nums text-stone-800 dark:text-slate-200">
                      {mastery}%
                    </span>
                  </div>
                  <div className="mb-3 h-1.5 w-full overflow-hidden rounded-full bg-stone-200 dark:bg-slate-800">
                    <div
                      className="h-full rounded-full bg-emerald-800 transition-all duration-300 dark:bg-emerald-500"
                      style={{ width: `${mastery}%` }}
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectOpening(opening, 'workspace')}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-stone-950 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-stone-800 dark:bg-white dark:text-stone-950 dark:hover:bg-stone-200 whitespace-nowrap"
                    >
                      <BookOpen className="h-3.5 w-3.5" />
                      Analyze
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectOpening(opening, 'training')}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs font-semibold text-stone-800 transition-colors hover:border-emerald-800/50 hover:text-emerald-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-emerald-500/50 whitespace-nowrap"
                    >
                      <Swords className="h-3.5 w-3.5" />
                      Train
                    </button>
                  </div>
                </div>
              </motion.article>
            );
          })}
        </div>
      )}
    </div>
  );
};
