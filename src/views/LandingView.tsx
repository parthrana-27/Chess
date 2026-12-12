import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { Chess } from 'chess.js';
import { motion } from 'motion/react';
import {
  ArrowRight,
  BookOpen,
  Bookmark,
  Brain,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  Flame,
  GitBranch,
  Hand,
  Pause,
  Play,
  RotateCcw,
  Swords,
  Target,
} from 'lucide-react';
import { OPENINGS, getOpeningOfTheDay } from '../chess/openings';
import { formatMovesToPgn, getFenFromMoves } from '../chess/evaluator';
import type { AppView, OpeningData } from '../chess/types';
import { InteractiveChessboard } from '../components/InteractiveChessboard';

const Chess3DScene = lazy(() =>
  import('../components/Chess3DScene').then((m) => ({ default: m.Chess3DScene }))
);
import { useProgress } from '../context/ProgressContext';
import { cn, playChessSound } from '../lib/utils';

interface LandingViewProps {
  onNavigate: (view: AppView) => void;
  onSelectOpening: (opening: OpeningData, targetView?: 'workspace' | 'training') => void;
}

const HERO_DEMOS = [
  {
    id: 'sicilian-defense',
    label: 'Sicilian Najdorf',
    eco: 'B90',
    moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6'],
  },
  {
    id: 'italian-game',
    label: 'Italian Game',
    eco: 'C50',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd3', 'd6'],
  },
  {
    id: 'queens-gambit',
    label: "Queen's Gambit",
    eco: 'D06',
    moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Be7', 'e3', 'O-O'],
  },
];

// Quick interactive 3-move trainer preview on the landing page (Italian Game for White)
const PREVIEW_DRILL = [
  { expected: 'e4', reply: 'e5', prompt: 'Claim the center with your king’s pawn (1.e4).' },
  { expected: 'Nf3', reply: 'Nc6', prompt: 'Develop your kingside knight and attack Black’s e5-pawn (2.Nf3).' },
  { expected: 'Bc4', reply: 'Bc5', prompt: 'Launch the Italian Game by targeting f7 with your bishop (3.Bc4).' },
];

export const LandingView: React.FC<LandingViewProps> = ({ onNavigate, onSelectOpening }) => {
  const { progress, darkMode, toggleBookmark } = useProgress();
  const [heroDemoIdx, setHeroDemoIdx] = useState(1);
  const [heroPly, setHeroPly] = useState(4);
  const [heroPlaying, setHeroPlaying] = useState(true);
  const [heroFreeMoves, setHeroFreeMoves] = useState<string[] | null>(null);

  // Interactive mini-trainer state
  const [previewChess, setPreviewChess] = useState(() => new Chess());
  const [previewStep, setPreviewStep] = useState(0);
  const [previewStatus, setPreviewStatus] = useState<'idle' | 'correct' | 'wrong' | 'complete'>('idle');
  const [previewFeedback, setPreviewFeedback] = useState<string>(PREVIEW_DRILL[0].prompt);

  const activeDemo = HERO_DEMOS[heroDemoIdx];
  const openingOfTheDay = useMemo(() => getOpeningOfTheDay(), []);
  const popularOpenings = useMemo(() => OPENINGS.slice(0, 6), []);

  useEffect(() => {
    if (!heroPlaying || heroFreeMoves) return;
    const timer = window.setInterval(() => {
      setHeroPly((prev) => {
        if (prev >= activeDemo.moves.length) {
          return 0;
        }
        return prev + 1;
      });
    }, 1400);
    return () => window.clearInterval(timer);
  }, [heroPlaying, heroFreeMoves, activeDemo.moves.length]);

  const activeHeroMoves = useMemo(() => {
    if (heroFreeMoves) return heroFreeMoves;
    return activeDemo.moves.slice(0, Math.min(heroPly, activeDemo.moves.length));
  }, [heroFreeMoves, heroPly, activeDemo.moves]);

  const { heroFen, heroLastMove } = useMemo(() => {
    const c = new Chess();
    let last: { from: string; to: string } | null = null;
    for (const san of activeHeroMoves) {
      const m = c.move(san);
      if (m) last = { from: m.from, to: m.to };
    }
    return { heroFen: c.fen(), heroLastMove: last };
  }, [activeHeroMoves]);

  const handleHero3DMove = ({ from, to, promotion }: { from: string; to: string; promotion?: string }) => {
    const c = new Chess(heroFen);
    const played = c.move({ from, to, promotion: promotion ?? 'q' });
    if (!played) return false;
    setHeroPlaying(false);
    playChessSound(c.inCheck() ? 'check' : played.captured ? 'capture' : 'move', progress.soundEnabled);
    setHeroFreeMoves([...activeHeroMoves, played.san]);
    return true;
  };

  const handlePreviewMove = ({ from, to, promotion }: { from: string; to: string; promotion?: string }) => {
    if (previewStatus === 'complete') return false;
    const next = new Chess(previewChess.fen());
    const played = next.move({ from, to, promotion: promotion ?? 'q' });
    if (!played) return false;

    const currentTask = PREVIEW_DRILL[previewStep];
    if (played.san !== currentTask.expected) {
      playChessSound('wrong', progress.soundEnabled);
      setPreviewStatus('wrong');
      setPreviewFeedback(`You played ${played.san}. Try ${currentTask.expected} to follow the Italian mainline.`);
      return false;
    }

    playChessSound('correct', progress.soundEnabled);
    setPreviewStatus('correct');

    if (currentTask.reply) {
      next.move(currentTask.reply);
    }
    setPreviewChess(next);

    if (previewStep + 1 >= PREVIEW_DRILL.length) {
      playChessSound('complete', progress.soundEnabled);
      setPreviewStep(PREVIEW_DRILL.length);
      setPreviewStatus('complete');
      setPreviewFeedback('Italian Game complete! Ready to train full branching lines in the Training Arena.');
    } else {
      const nextIdx = previewStep + 1;
      setPreviewStep(nextIdx);
      setPreviewFeedback(PREVIEW_DRILL[nextIdx].prompt);
    }
    return true;
  };

  const resetPreview = () => {
    setPreviewChess(new Chess());
    setPreviewStep(0);
    setPreviewStatus('idle');
    setPreviewFeedback(PREVIEW_DRILL[0].prompt);
  };

  const otdFen = useMemo(() => getFenFromMoves(openingOfTheDay.startingMoves), [openingOfTheDay]);

  return (
    <div className="relative overflow-hidden bg-[#FAFAF8] dark:bg-[#0D1016]">
      {/* EDITORIAL WHITE HERO + INTERACTIVE 3D CHESS STAGE */}
      <section className="relative border-b border-stone-200/90 bg-white dark:border-slate-800/80 dark:bg-[#0D1016]">
        <div className="mx-auto max-w-7xl px-6 py-10 lg:px-10 lg:py-14">
          <div className="grid items-stretch gap-10 lg:grid-cols-12 lg:gap-12">
            {/* Hero Left Editorial Copy */}
            <div className="flex flex-col justify-center lg:col-span-5">
              <p className="mb-4 text-xs font-medium tracking-wide text-emerald-800 dark:text-emerald-400">
                OpeningIQ · Chess Opening Academy
              </p>
              <h1 className="font-display text-4xl font-semibold tracking-tight text-stone-950 sm:text-5xl lg:text-[3.25rem] lg:leading-[1.08] dark:text-white">
                Every Great Game Begins with a Great Opening.
              </h1>
              <p className="mt-5 text-base leading-relaxed text-stone-600 dark:text-slate-300">
                Study 15 grandmaster openings on an interactive 3D sculpted board, drill branching lines with spaced repetition, build custom PGN repertoires, and analyze plans with an engine-grounded coach.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3.5">
                <button
                  type="button"
                  onClick={() => onNavigate('explorer')}
                  className="inline-flex items-center gap-2 rounded-lg bg-stone-950 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-stone-800 dark:bg-white dark:text-stone-950 dark:hover:bg-stone-200 whitespace-nowrap shrink-0"
                >
                  <Compass className="h-4 w-4" />
                  Explore Openings
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('training')}
                  className="inline-flex items-center gap-2 rounded-lg border border-stone-300 bg-white px-5 py-3 text-sm font-semibold text-stone-900 transition-colors hover:border-stone-900 hover:bg-stone-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:border-slate-500 whitespace-nowrap shrink-0"
                >
                  <Swords className="h-4 w-4 text-emerald-800 dark:text-emerald-400" />
                  Start Training
                </button>
              </div>

              {/* Grounded quantitative facts strip */}
              <div className="mt-10 grid grid-cols-3 gap-6 border-t border-stone-200 pt-6 dark:border-slate-800">
                <div>
                  <div className="font-display text-2xl font-semibold tabular-nums text-stone-950 dark:text-white">15</div>
                  <div className="mt-0.5 text-xs text-stone-500 dark:text-slate-400">Verified ECO Openings</div>
                </div>
                <div>
                  <div className="font-display text-2xl font-semibold tabular-nums text-stone-950 dark:text-white">30+</div>
                  <div className="mt-0.5 text-xs text-stone-500 dark:text-slate-400">Branching Variations</div>
                </div>
                <div>
                  <div className="font-display text-2xl font-semibold tabular-nums text-stone-950 dark:text-white">6</div>
                  <div className="mt-0.5 text-xs text-stone-500 dark:text-slate-400">Tactical Opening Traps</div>
                </div>
              </div>
            </div>

            {/* Hero Right: Sculpted Interactive 3D Chess Stage */}
            <div className="flex flex-col lg:col-span-7">
              <div className="flex flex-1 flex-col rounded-2xl border border-stone-200/90 bg-[#F6F6F3] p-3.5 shadow-[0_8px_30px_rgba(20,20,18,0.06)] dark:border-slate-800 dark:bg-[#11151E]">
                {/* Top opening selector bar */}
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1 rounded-lg bg-white p-1 border border-stone-200/80 dark:border-slate-800 dark:bg-slate-900">
                    {HERO_DEMOS.map((demo, idx) => (
                      <button
                        key={demo.id}
                        type="button"
                        onClick={() => {
                          setHeroDemoIdx(idx);
                          setHeroFreeMoves(null);
                          setHeroPly(1);
                          setHeroPlaying(true);
                        }}
                        className={cn(
                          'rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0',
                          heroDemoIdx === idx && !heroFreeMoves
                            ? 'bg-stone-950 text-white dark:bg-white dark:text-stone-950'
                            : 'text-stone-600 hover:text-stone-950 dark:text-slate-400 dark:hover:text-white'
                        )}
                      >
                        {demo.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-1.5 text-[11px] text-stone-500 dark:text-slate-400">
                    <Hand className="h-3.5 w-3.5 text-emerald-800 dark:text-emerald-400" />
                    <span>Drag to orbit · Click piece to move</span>
                  </div>
                </div>

                {/* Live Three.js Interactive 3D Chessboard */}
                <div className="relative h-[400px] sm:h-[430px] w-full flex-1">
                  <Suspense
                    fallback={
                      <div className="flex h-full w-full items-center justify-center rounded-xl border border-stone-200/80 bg-stone-100/70 text-xs font-medium text-stone-500 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
                        Loading 3D Chessboard...
                      </div>
                    }
                  >
                    <Chess3DScene
                      fen={heroFen}
                      orientation={activeDemo.id === 'sicilian-defense' ? 'black' : 'white'}
                      interactive
                      lastMove={heroLastMove}
                      onMove={handleHero3DMove}
                      darkBackdrop={darkMode}
                      className="h-full w-full"
                    />
                  </Suspense>
                </div>

                {/* Playback & Notation Bar */}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3 px-1 text-xs">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      aria-label="Previous opening move"
                      onClick={() => {
                        setHeroPlaying(false);
                        setHeroFreeMoves(null);
                        setHeroPly((p) => Math.max(0, p - 1));
                      }}
                      className="rounded-md border border-stone-200 bg-white p-1.5 text-stone-700 hover:border-stone-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={heroPlaying ? 'Pause opening animation' : 'Play opening animation'}
                      onClick={() => {
                        setHeroFreeMoves(null);
                        setHeroPlaying((p) => !p);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-md border border-stone-200 bg-white px-2.5 py-1.5 font-medium text-stone-800 transition-colors hover:border-stone-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    >
                      {heroPlaying && !heroFreeMoves ? (
                        <Pause className="h-3 w-3" />
                      ) : (
                        <Play className="h-3 w-3" />
                      )}
                      {heroPlaying && !heroFreeMoves ? 'Pause' : 'Play'}
                    </button>
                    <button
                      type="button"
                      aria-label="Next opening move"
                      onClick={() => {
                        setHeroPlaying(false);
                        setHeroFreeMoves(null);
                        setHeroPly((p) => Math.min(activeDemo.moves.length, p + 1));
                      }}
                      className="rounded-md border border-stone-200 bg-white p-1.5 text-stone-700 hover:border-stone-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="min-w-0 flex-1 truncate font-mono text-stone-600 dark:text-slate-300">
                    <span className="font-semibold text-emerald-800 dark:text-emerald-400">
                      {heroFreeMoves ? 'Free Play' : activeDemo.eco}
                    </span>
                    <span className="mx-1.5 text-stone-400">·</span>
                    <span>
                      {activeHeroMoves.length > 0
                        ? formatMovesToPgn(activeHeroMoves)
                        : 'Starting position'}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      const found = OPENINGS.find((o) => o.id === activeDemo.id);
                      if (found) onSelectOpening(found, 'workspace');
                    }}
                    className="font-semibold text-emerald-800 hover:text-emerald-950 dark:text-emerald-400 whitespace-nowrap shrink-0"
                  >
                    Analyze →
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* OPENING OF THE DAY + INTERACTIVE TRAINER PREVIEW */}
      <section className="mx-auto max-w-7xl px-6 py-14 lg:px-10">
        <div className="grid items-stretch gap-8 lg:grid-cols-12">
          {/* Opening of the Day */}
          <div className="glass-panel flex flex-col justify-between rounded-xl p-6 lg:col-span-7">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500 dark:text-slate-400">
                <span className="font-mono font-semibold text-emerald-800 dark:text-emerald-400">
                  Opening of the Day · {openingOfTheDay.eco}
                </span>
                <span>
                  {openingOfTheDay.color === 'white' ? 'White Repertoire' : 'Black Defense'} · {openingOfTheDay.style} · {openingOfTheDay.difficulty}
                </span>
              </div>

              <div className="mt-5 grid gap-6 sm:grid-cols-12 sm:items-center">
                <div className="sm:col-span-5">
                  <InteractiveChessboard
                    fen={otdFen}
                    orientation={openingOfTheDay.color}
                    interactive={false}
                    mini
                    theme={progress.boardTheme}
                  />
                </div>
                <div className="sm:col-span-7">
                  <h2 className="font-display text-2xl font-semibold text-stone-950 dark:text-white">
                    {openingOfTheDay.name}
                  </h2>
                  <p className="mt-2 font-mono text-xs text-emerald-800 dark:text-emerald-400">
                    {formatMovesToPgn(openingOfTheDay.startingMoves.slice(0, 8))}
                  </p>
                  <p className="mt-3 text-sm leading-relaxed text-stone-600 dark:text-slate-300">
                    {openingOfTheDay.overview}
                  </p>
                  <div className="mt-5 flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={() => onSelectOpening(openingOfTheDay, 'workspace')}
                      className="inline-flex items-center gap-2 rounded-lg bg-stone-950 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-stone-800 dark:bg-white dark:text-stone-950 dark:hover:bg-stone-200 whitespace-nowrap shrink-0"
                    >
                      <BookOpen className="h-3.5 w-3.5" />
                      Study Workspace
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectOpening(openingOfTheDay, 'training')}
                      className="inline-flex items-center gap-2 rounded-lg border border-stone-300 bg-white px-4 py-2 text-xs font-semibold text-stone-800 transition-colors hover:border-stone-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 whitespace-nowrap shrink-0"
                    >
                      <Play className="h-3.5 w-3.5" />
                      Drill This Line
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Interactive Trainer Preview */}
          <div className="glass-panel flex flex-col justify-between rounded-xl p-6 lg:col-span-5">
            <div>
              <div className="flex items-center justify-between gap-2">
                <p className="font-mono text-xs font-semibold text-amber-800 dark:text-amber-400">
                  Interactive Trainer Preview
                </p>
                <button
                  type="button"
                  onClick={resetPreview}
                  aria-label="Reset trainer preview"
                  className="inline-flex items-center gap-1 text-xs text-stone-500 hover:text-stone-950 dark:text-slate-400 dark:hover:text-white"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset
                </button>
              </div>
              <h3 className="mt-1 font-display text-lg font-semibold text-stone-950 dark:text-white">
                Play the Italian Game (3 Moves)
              </h3>
              <p
                className={cn(
                  'mt-1.5 min-h-[2.5rem] text-xs leading-relaxed',
                  previewStatus === 'wrong'
                    ? 'text-rose-700 dark:text-rose-400'
                    : previewStatus === 'complete'
                      ? 'text-emerald-800 dark:text-emerald-400'
                      : 'text-stone-600 dark:text-slate-300'
                )}
              >
                {previewFeedback}
              </p>

              <div className="mx-auto mt-3 max-w-[270px]">
                <InteractiveChessboard
                  fen={previewChess.fen()}
                  orientation="white"
                  interactive={previewStatus !== 'complete'}
                  theme={progress.boardTheme}
                  onMove={handlePreviewMove}
                />
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-stone-200/80 pt-3 text-xs dark:border-slate-800/80">
              <span className="font-mono tabular-nums text-stone-500 dark:text-slate-400">
                Step {Math.min(previewStep + (previewStatus === 'complete' ? 0 : 1), PREVIEW_DRILL.length)} / {PREVIEW_DRILL.length}
              </span>
              <button
                type="button"
                onClick={() => onNavigate('training')}
                className="inline-flex items-center gap-1 font-semibold text-stone-900 hover:text-emerald-800 dark:text-emerald-400"
              >
                Full Training Arena
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* POPULAR CHESS OPENINGS */}
      <section className="mx-auto max-w-7xl px-6 pb-14 lg:px-10">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-semibold text-stone-950 dark:text-white">
              Popular Chess Openings
            </h2>
            <p className="mt-1 text-sm text-stone-600 dark:text-slate-400">
              Jump directly into grandmaster-verified mainlines and critical sidelines.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('explorer')}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-800 hover:text-emerald-950 dark:text-emerald-400"
          >
            View all 15 openings
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {popularOpenings.map((opening) => {
            const isBookmarked = progress.bookmarkedOpeningIds.includes(opening.id);
            const fen = getFenFromMoves(opening.startingMoves.slice(0, 6));
            return (
              <motion.article
                key={opening.id}
                whileHover={{ y: -2 }}
                transition={{ duration: 0.16 }}
                className="glass-panel group flex flex-col justify-between rounded-xl p-4 transition-colors hover:border-stone-400/80 dark:hover:border-slate-600"
              >
                <div className="flex gap-4">
                  <div className="w-28 shrink-0">
                    <InteractiveChessboard
                      fen={fen}
                      orientation={opening.color}
                      interactive={false}
                      mini
                      theme={progress.boardTheme}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="truncate font-display text-base font-semibold text-stone-950 dark:text-white">
                        {opening.name}
                      </h3>
                      <button
                        type="button"
                        aria-label={isBookmarked ? `Remove ${opening.name} bookmark` : `Bookmark ${opening.name}`}
                        onClick={() => toggleBookmark(opening.id)}
                        className="rounded-md p-1 text-stone-400 transition-colors hover:text-emerald-800 dark:hover:text-emerald-400"
                      >
                        <Bookmark
                          className={cn(
                            'h-4 w-4',
                            isBookmarked && 'fill-emerald-800 text-emerald-800 dark:fill-emerald-400 dark:text-emerald-400'
                          )}
                        />
                      </button>
                    </div>
                    <p className="mt-1 text-xs text-stone-500 dark:text-slate-400">
                      <span className="font-mono font-semibold text-emerald-800 dark:text-emerald-400">
                        {opening.eco}
                      </span>
                      <span aria-hidden="true"> · </span>
                      <span>{opening.color === 'white' ? 'White' : 'Black'}</span>
                      <span aria-hidden="true"> · </span>
                      <span>{opening.style}</span>
                    </p>
                    <p className="mt-2 truncate font-mono text-[11px] text-stone-600 dark:text-slate-300">
                      {formatMovesToPgn(opening.startingMoves.slice(0, 6))}
                    </p>
                    <p className="mt-1.5 line-clamp-2 text-xs text-stone-500 dark:text-slate-400">
                      {opening.tagline}
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-stone-200/80 pt-3 dark:border-slate-800/80">
                  <span className="text-xs text-stone-500 dark:text-slate-400">
                    {opening.difficulty}
                  </span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => onSelectOpening(opening, 'training')}
                      className="text-xs font-medium text-stone-600 hover:text-stone-950 dark:text-slate-300 dark:hover:text-white"
                    >
                      Train
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectOpening(opening, 'workspace')}
                      className="text-xs font-semibold text-emerald-800 hover:text-emerald-950 dark:text-emerald-400"
                    >
                      Analyze →
                    </button>
                  </div>
                </div>
              </motion.article>
            );
          })}
        </div>
      </section>

      {/* LEARNING PROGRESSION & PLATFORM CAPABILITIES */}
      <section className="border-t border-stone-200/90 bg-white py-14 dark:border-slate-800/80 dark:bg-[#11151E]">
        <div className="mx-auto max-w-7xl px-6 lg:px-10">
          <div className="mb-8 max-w-2xl">
            <h2 className="font-display text-2xl font-semibold text-stone-950 dark:text-white">
              Structured Progression from First Move to Repertoire Mastery
            </h2>
            <p className="mt-1.5 text-sm text-stone-600 dark:text-slate-400">
              Every tool in OpeningIQ connects directly to your live board state and spaced repetition memory curve.
            </p>
          </div>

          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
            {[
              {
                icon: GitBranch,
                title: '01. Branching Move Trees',
                desc: 'Explore mainlines and critical sidelines in 2D or interactive 3D with strategic arrows and built-in engine evaluation.',
                action: 'Open Workspace',
                view: 'workspace' as AppView,
              },
              {
                icon: Flame,
                title: '02. Spaced Repetition Drills',
                desc: 'Practice as White or Black with Guess-the-Next-Move, hints, streak tracking, and automatic weak-move reviews.',
                action: 'Launch Arena',
                view: 'training' as AppView,
              },
              {
                icon: Target,
                title: '03. Personal PGN Repertoire',
                desc: 'Build custom White and Black lines on the board, visualize branching trees, and import or export standard PGN files.',
                action: 'Build Repertoire',
                view: 'repertoire' as AppView,
              },
              {
                icon: Brain,
                title: '04. Grounded AI Coach',
                desc: 'Ask why moves work, compare structures, and learn middlegame plans anchored to real engine evaluations.',
                action: 'Ask AI Coach',
                view: 'coach' as AppView,
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="flex flex-col justify-between rounded-xl border border-stone-200/90 bg-[#FAFAF8] p-5 dark:border-slate-800 dark:bg-[#141923]"
                >
                  <div>
                    <div className="mb-3 inline-flex h-9 w-9 items-center justify-center rounded-lg border border-stone-200 bg-white text-emerald-800 dark:border-slate-700 dark:bg-slate-900 dark:text-emerald-400">
                      <Icon className="h-4 w-4" />
                    </div>
                    <h3 className="font-display text-base font-semibold text-stone-950 dark:text-white">
                      {item.title}
                    </h3>
                    <p className="mt-2 text-xs leading-relaxed text-stone-600 dark:text-slate-400">
                      {item.desc}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate(item.view)}
                    className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800 hover:text-emerald-950 dark:text-emerald-400"
                  >
                    {item.action}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>

          <div className="mt-10 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-stone-200/90 bg-[#FAFAF8] px-6 py-5 dark:border-slate-800 dark:bg-[#141923]">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-800 dark:text-emerald-400" />
              <p className="text-sm text-stone-700 dark:text-slate-200">
                <strong className="font-semibold text-stone-950 dark:text-white">Ready to track your accuracy?</strong>{' '}
                Your dashboard currently logs {progress.totalSessions} training sessions and a {progress.currentStreak}-day study streak.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('overview')}
              className="inline-flex items-center gap-2 rounded-lg bg-stone-950 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-stone-800 dark:bg-white dark:text-stone-950 dark:hover:bg-stone-200 whitespace-nowrap shrink-0"
            >
              Open Dashboard
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
