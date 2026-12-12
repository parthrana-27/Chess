import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowLeftRight,
  Brain,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Cpu,
  Download,
  FileSearch,
  Loader2,
  Play,
  RefreshCw,
  Sparkles,
  Square,
} from 'lucide-react';
import { parsePgnMoves } from '../chess/evaluator';
import {
  reviewGameMoves,
  SAMPLE_REVIEW_GAMES,
  summarizeGameReview,
  type MoveClassification,
  type ReviewedPly,
} from '../chess/gameReview';
import type { BoardArrow, SideColor } from '../chess/types';
import { CoachMessageContent } from '../components/CoachMessageContent';
import { InteractiveChessboard } from '../components/InteractiveChessboard';
import { useProgress } from '../context/ProgressContext';
import { streamCoachExplanation } from '../lib/coachStream';
import { cn } from '../lib/utils';
import type { CoachPositionContext } from './CoachView';

export interface ReviewGameRequest {
  pgn: string;
  orientation?: SideColor;
  key: number;
}

interface ReviewViewProps {
  onAskCoach: (context: CoachPositionContext) => void;
  initialReviewRequest?: ReviewGameRequest | null;
}

const CLASSIFICATION_STYLES: Record<
  MoveClassification,
  { label: string; badge: string }
> = {
  best: {
    label: 'Best',
    badge: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  },
  good: {
    label: 'Good',
    badge: 'bg-stone-200/80 text-stone-700 dark:bg-slate-800 dark:text-slate-300',
  },
  inaccuracy: {
    label: 'Inaccuracy',
    badge: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  },
  mistake: {
    label: 'Mistake',
    badge: 'bg-orange-500/20 text-orange-700 dark:text-orange-300',
  },
  blunder: {
    label: 'Blunder',
    badge: 'bg-rose-500/20 text-rose-700 dark:text-rose-300',
  },
};

export const ReviewView: React.FC<ReviewViewProps> = ({
  onAskCoach,
  initialReviewRequest,
}) => {
  const { progress, darkMode, syncChessComProfile } = useProgress();

  const [ccInput, setCcInput] = useState(progress.chessCom?.username ?? '');
  const [ccLoading, setCcLoading] = useState(false);
  const [ccError, setCcError] = useState<string | null>(null);
  const [showChessComGames, setShowChessComGames] = useState(Boolean(progress.chessCom?.recentGames.length));

  const [pgnInput, setPgnInput] = useState(SAMPLE_REVIEW_GAMES[0].pgn);
  const [pgnError, setPgnError] = useState<string | null>(null);
  const [depth, setDepth] = useState<8 | 10 | 12>(10);
  const [moves, setMoves] = useState<string[]>(() => {
    const parsed = parsePgnMoves(SAMPLE_REVIEW_GAMES[0].pgn, 200);
    return parsed.ok ? parsed.moves : [];
  });
  const [reviewedPlies, setReviewedPlies] = useState<ReviewedPly[]>([]);
  const [selectedPly, setSelectedPly] = useState<number>(0);
  const [orientation, setOrientation] = useState<SideColor>('white');
  const [analyzing, setAnalyzing] = useState(false);
  const [progressInfo, setProgressInfo] = useState<{ done: number; total: number }>({
    done: 0,
    total: 0,
  });

  const [aiText, setAiText] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const reviewAbortRef = useRef<AbortController | null>(null);
  const aiAbortRef = useRef<AbortController | null>(null);

  const handledRequestKeyRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      reviewAbortRef.current?.abort();
      aiAbortRef.current?.abort();
    };
  }, []);

  const fetchChessComGames = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = ccInput.trim() || progress.chessCom?.username || '';
    if (!target) {
      setCcError('Enter a Chess.com username.');
      return;
    }
    setCcLoading(true);
    setCcError(null);
    try {
      const snapshot = await syncChessComProfile(target);
      setCcInput(snapshot.username);
      setShowChessComGames(true);
    } catch (err) {
      setCcError(err instanceof Error ? err.message : 'Unable to fetch Chess.com games.');
    } finally {
      setCcLoading(false);
    }
  };

  const boardPositions = useMemo(() => {
    const c = new Chess();
    const list: Array<{ fen: string; lastMove: { from: string; to: string } | null }> = [
      { fen: c.fen(), lastMove: null },
    ];
    for (const san of moves) {
      const m = c.move(san);
      if (!m) break;
      list.push({ fen: c.fen(), lastMove: { from: m.from, to: m.to } });
    }
    return list;
  }, [moves]);

  const clampedPly = Math.max(0, Math.min(selectedPly, boardPositions.length - 1));
  const activeBoard = boardPositions[clampedPly] ?? boardPositions[0];
  const activePlyReview = clampedPly > 0 ? reviewedPlies[clampedPly - 1] ?? null : null;
  const summary = useMemo(() => summarizeGameReview(reviewedPlies), [reviewedPlies]);

  const boardArrows: BoardArrow[] = useMemo(() => {
    if (!activePlyReview) return [];
    if (
      activePlyReview.bestMoveFrom &&
      activePlyReview.bestMoveTo &&
      activePlyReview.classification !== 'best'
    ) {
      return [
        {
          from: activePlyReview.bestMoveFrom,
          to: activePlyReview.bestMoveTo,
          color: 'cyan',
        },
      ];
    }
    return [];
  }, [activePlyReview]);

  const chartData = useMemo(() => {
    return reviewedPlies.map((p) => ({
      ply: p.ply,
      label: `${p.moveNumber}${p.mover === 'w' ? '.' : '...'}${p.san}`,
      evalPawns: p.chartPawns,
      evalLabel: p.evalLabel,
      classification: CLASS_LABEL(p.classification),
    }));
  }, [reviewedPlies]);

  function CLASS_LABEL(c: MoveClassification) {
    return CLASSIFICATION_STYLES[c].label;
  }

  const startReview = async (overridePgn?: string) => {
    const source = overridePgn ?? pgnInput;
    const parsed = parsePgnMoves(source, 200);
    if (!parsed.ok) {
      setPgnError(parsed.error);
      return;
    }

    setPgnError(null);
    reviewAbortRef.current?.abort();
    aiAbortRef.current?.abort();
    setAiText('');
    setAiError(null);

    setMoves(parsed.moves);
    setReviewedPlies([]);
    setSelectedPly(0);
    setAnalyzing(true);
    setProgressInfo({ done: 0, total: parsed.moves.length + 1 });

    const controller = new AbortController();
    reviewAbortRef.current = controller;

    try {
      const results = await reviewGameMoves(parsed.moves, {
        depth,
        signal: controller.signal,
        onProgress: (done, total, partial) => {
          if (!controller.signal.aborted) {
            setProgressInfo({ done, total });
            setReviewedPlies(partial);
          }
        },
      });
      if (!controller.signal.aborted) {
        setReviewedPlies(results);
        const sum = summarizeGameReview(results);
        if (sum.biggestTurningPoint) {
          setSelectedPly(sum.biggestTurningPoint.ply);
        } else if (results.length > 0) {
          setSelectedPly(results.length);
        }
      }
    } catch (err) {
      if (!(err instanceof Error && err.name === 'AbortError')) {
        setPgnError(err instanceof Error ? err.message : 'Unable to analyze game.');
      }
    } finally {
      if (reviewAbortRef.current === controller) {
        reviewAbortRef.current = null;
      }
      setAnalyzing(false);
    }
  };

  useEffect(() => {
    if (!initialReviewRequest || handledRequestKeyRef.current === initialReviewRequest.key) {
      return;
    }
    handledRequestKeyRef.current = initialReviewRequest.key;
    setPgnInput(initialReviewRequest.pgn);
    if (initialReviewRequest.orientation) {
      setOrientation(initialReviewRequest.orientation);
    }
    void startReview(initialReviewRequest.pgn);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialReviewRequest]);

  const handleExplainSelectedMove = async () => {
    if (!activePlyReview || aiLoading) return;
    aiAbortRef.current?.abort();
    const controller = new AbortController();
    aiAbortRef.current = controller;

    setAiText('');
    setAiError(null);
    setAiLoading(true);

    const moverName = activePlyReview.mover === 'w' ? 'White' : 'Black';
    const promptQuestion =
      activePlyReview.classification === 'best'
        ? `Why was ${activePlyReview.moveNumber}${activePlyReview.mover === 'w' ? '.' : '...'} ${activePlyReview.san} the best move here?`
        : `${moverName} played ${activePlyReview.moveNumber}${activePlyReview.mover === 'w' ? '.' : '...'} ${activePlyReview.san} (${CLASS_LABEL(activePlyReview.classification)}, losing ~${(activePlyReview.cpLoss / 100).toFixed(2)} pawns). Why was ${activePlyReview.bestMoveSan || 'the engine choice'} better?`;

    try {
      await streamCoachExplanation(
        {
          question: promptQuestion,
          fen: activePlyReview.fenBefore,
          openingName: 'PGN Game Review',
          moveHistory: moves.slice(0, activePlyReview.ply - 1),
          evalSummary: activePlyReview.summary,
          bestMove: activePlyReview.bestMoveSan,
          pvLine: activePlyReview.pv.join(' '),
          engineName: 'Stockfish 19',
          engineDepth: depth,
        },
        {
          onDelta: (delta) => {
            if (!controller.signal.aborted) {
              setAiText((prev) => prev + delta);
            }
          },
        },
        controller.signal
      );
    } catch (err) {
      if (!(err instanceof Error && err.name === 'AbortError')) {
        setAiError(err instanceof Error ? err.message : 'Unable to reach AI Coach.');
      }
    } finally {
      if (aiAbortRef.current === controller) {
        aiAbortRef.current = null;
      }
      setAiLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-6 py-6 lg:px-10">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            PGN Game Review
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Analyze full games with Stockfish 19 to spot blunders, eval swings, and Gemini coaching notes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {SAMPLE_REVIEW_GAMES.map((sample) => (
            <button
              key={sample.id}
              type="button"
              disabled={analyzing}
              onClick={() => {
                setPgnInput(sample.pgn);
                void startReview(sample.pgn);
              }}
              className="rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 transition-colors hover:border-emerald-500/50 hover:text-emerald-800 disabled:opacity-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:text-emerald-300"
            >
              Sample: {sample.title}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setShowChessComGames((v) => !v)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors',
              showChessComGames
                ? 'border-emerald-700 bg-emerald-700 text-white dark:border-emerald-500 dark:bg-emerald-500 dark:text-slate-950'
                : 'border-emerald-700/40 bg-emerald-50 text-emerald-900 hover:bg-emerald-100 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300'
            )}
          >
            <Download className="h-3.5 w-3.5" />
            Chess.com Import
          </button>
        </div>
      </div>

      {/* Chess.com Quick Game Importer */}
      {showChessComGames && (
        <div className="glass-panel mb-5 rounded-2xl p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-sm font-semibold text-stone-950 dark:text-white">
                Import Recent Chess.com Games
              </h2>
              <p className="text-xs text-stone-500 dark:text-slate-400">
                {progress.chessCom
                  ? `Showing recent games for @${progress.chessCom.username}. Click any game to run full Stockfish blunder review.`
                  : 'Fetch recent Rapid, Blitz, or Bullet games from any public Chess.com account.'}
              </p>
            </div>
            <form onSubmit={(e) => void fetchChessComGames(e)} className="flex items-center gap-2">
              <input
                type="text"
                value={ccInput}
                onChange={(e) => setCcInput(e.target.value)}
                placeholder="Chess.com username"
                aria-label="Chess.com username for game import"
                className="w-44 rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs text-stone-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
              <button
                type="submit"
                disabled={ccLoading}
                className="inline-flex items-center gap-1.5 rounded-xl bg-stone-950 px-3 py-1.5 text-xs font-semibold text-white hover:bg-stone-800 disabled:opacity-50 dark:bg-white dark:text-stone-950"
              >
                {ccLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                {ccLoading ? 'Fetching...' : 'Fetch Games'}
              </button>
            </form>
          </div>
          {ccError && <p className="mt-2 text-xs text-rose-600 dark:text-rose-400">{ccError}</p>}

          {progress.chessCom && progress.chessCom.recentGames.length > 0 && (
            <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {progress.chessCom.recentGames.slice(0, 8).map((g) => (
                <button
                  key={g.id}
                  type="button"
                  disabled={analyzing}
                  onClick={() => {
                    setPgnInput(g.pgn);
                    setOrientation(g.userColor);
                    void startReview(g.pgn);
                  }}
                  className="flex flex-col justify-between rounded-xl border border-stone-200/90 bg-white/80 p-2.5 text-left transition-colors hover:border-emerald-600/60 disabled:opacity-50 dark:border-slate-800 dark:bg-slate-950/60 dark:hover:border-emerald-500/60"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span
                      className={cn(
                        'rounded px-1.5 py-0.5 font-mono font-bold uppercase',
                        g.result === 'win'
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : g.result === 'loss'
                            ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                            : 'bg-stone-200 text-stone-700 dark:bg-slate-800 dark:text-slate-300'
                      )}
                    >
                      {g.result}
                    </span>
                    <span className="font-mono text-[10px] uppercase text-stone-500 dark:text-slate-400">
                      {g.timeClass} · {g.userColor}
                    </span>
                  </div>
                  <div className="mt-1.5 truncate text-xs font-semibold text-stone-950 dark:text-white">
                    vs {g.opponentUsername} ({g.opponentRating || '?'})
                  </div>
                  <div className="mt-0.5 truncate text-[11px] text-stone-500 dark:text-slate-400">
                    <span className="font-mono text-emerald-700 dark:text-emerald-400">{g.eco}</span> {g.openingName}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* PGN Input & Run Bar */}
      <div className="glass-panel mb-6 rounded-2xl p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
          <div className="flex-1">
            <label
              htmlFor="pgn-review-input"
              className="mb-1.5 block font-mono text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-slate-400"
            >
              Paste PGN or SAN Moves (up to 200 plies)
            </label>
            <textarea
              id="pgn-review-input"
              rows={2}
              value={pgnInput}
              onChange={(e) => setPgnInput(e.target.value)}
              placeholder="1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 ..."
              className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 font-mono text-xs text-stone-900 placeholder:text-stone-400 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-stone-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
              {([8, 10, 12] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  disabled={analyzing}
                  onClick={() => setDepth(d)}
                  className={cn(
                    'rounded-lg px-2.5 py-1.5 font-mono text-xs font-semibold transition-colors',
                    depth === d
                      ? 'bg-stone-950 text-white dark:bg-white dark:text-stone-950'
                      : 'text-stone-500 hover:text-stone-900 dark:text-slate-400'
                  )}
                >
                  d{d}
                </button>
              ))}
            </div>

            {analyzing ? (
              <button
                type="button"
                onClick={() => reviewAbortRef.current?.abort()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs font-semibold text-rose-700 hover:bg-rose-500/20 dark:text-rose-300 whitespace-nowrap"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                Stop ({progressInfo.done}/{progressInfo.total})
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void startReview()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-stone-950 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-stone-800 dark:bg-white dark:text-stone-950 dark:hover:bg-stone-200 whitespace-nowrap"
              >
                <Play className="h-3.5 w-3.5" />
                Analyze Game
              </button>
            )}
          </div>
        </div>

        {pgnError && (
          <p className="mt-2 text-xs font-medium text-rose-600 dark:text-rose-400">{pgnError}</p>
        )}

        {analyzing && progressInfo.total > 0 && (
          <div className="mt-3">
            <div className="mb-1 flex items-center justify-between text-[11px] font-mono text-stone-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <Loader2 className="h-3 w-3 animate-spin text-emerald-600" />
                Stockfish 19 sweeping game positions...
              </span>
              <span>
                {progressInfo.done} / {progressInfo.total} positions
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-stone-200 dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-emerald-700 transition-all duration-200 dark:bg-emerald-500"
                style={{
                  width: `${Math.round((progressInfo.done / progressInfo.total) * 100)}%`,
                }}
              />
            </div>
          </div>
        )}
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-12">
        {/* Left: Board + Transport + Selected Ply Details */}
        <div className="glass-panel rounded-2xl p-5 lg:col-span-5">
          <div className="mb-3 flex items-center justify-between text-xs">
            <span className="font-semibold text-stone-900 dark:text-white">
              {clampedPly === 0
                ? 'Starting Position'
                : `Move ${Math.ceil(clampedPly / 2)}${clampedPly % 2 === 1 ? '.' : '...'} ${moves[clampedPly - 1] ?? ''}`}
            </span>
            {activePlyReview && (
              <span
                className={cn(
                  'rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold',
                  CLASSIFICATION_STYLES[activePlyReview.classification].badge
                )}
              >
                {CLASS_LABEL(activePlyReview.classification)} · {activePlyReview.evalLabel}
              </span>
            )}
          </div>

          <InteractiveChessboard
            fen={activeBoard.fen}
            orientation={orientation}
            interactive={false}
            theme={progress.boardTheme}
            lastMove={activeBoard.lastMove}
            arrows={boardArrows}
            feedbackSquare={
              activePlyReview &&
              (activePlyReview.classification === 'blunder' ||
                activePlyReview.classification === 'mistake')
                ? { square: activePlyReview.to, status: 'wrong' }
                : activePlyReview?.classification === 'best'
                  ? { square: activePlyReview.to, status: 'correct' }
                  : null
            }
          />

          {/* Transport Bar */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-stone-200/80 pt-3 dark:border-slate-800">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Go to start"
                onClick={() => setSelectedPly(0)}
                className="rounded-lg border border-stone-200 p-2 text-stone-700 hover:border-emerald-500 dark:border-slate-700 dark:text-slate-300"
              >
                <ChevronsLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Previous ply"
                onClick={() => setSelectedPly((p) => Math.max(0, p - 1))}
                className="rounded-lg border border-stone-200 p-2 text-stone-700 hover:border-emerald-500 dark:border-slate-700 dark:text-slate-300"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Next ply"
                onClick={() => setSelectedPly((p) => Math.min(boardPositions.length - 1, p + 1))}
                className="rounded-lg border border-stone-200 p-2 text-stone-700 hover:border-emerald-500 dark:border-slate-700 dark:text-slate-300"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Go to end"
                onClick={() => setSelectedPly(boardPositions.length - 1)}
                className="rounded-lg border border-stone-200 p-2 text-stone-700 hover:border-emerald-500 dark:border-slate-700 dark:text-slate-300"
              >
                <ChevronsRight className="h-4 w-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => setOrientation((o) => (o === 'white' ? 'black' : 'white'))}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 px-3 py-1.5 text-xs font-medium text-stone-700 hover:border-emerald-500 dark:border-slate-700 dark:text-slate-300"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
              Flip
            </button>
          </div>

          {activePlyReview && (
            <div className="mt-4 space-y-2 rounded-xl border border-stone-200 bg-stone-50 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-950/60">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-semibold text-stone-900 dark:text-white">
                  <Cpu className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
                  Stockfish 19 Verdict
                </span>
                <span className="font-mono text-[11px] text-stone-500 dark:text-slate-400">
                  Loss: {(activePlyReview.cpLoss / 100).toFixed(2)} pawns
                </span>
              </div>
              <p className="font-mono text-[11px] text-stone-600 dark:text-slate-300">
                Played: <strong>{activePlyReview.san}</strong> · Engine Best:{' '}
                <strong className="text-cyan-700 dark:text-cyan-300">
                  {activePlyReview.bestMoveSan || '—'}
                </strong>
                {activePlyReview.pv.length > 0 && ` (${activePlyReview.pv.slice(0, 5).join(' ')})`}
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  disabled={aiLoading}
                  onClick={() => void handleExplainSelectedMove()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-stone-950 px-3 py-1.5 text-xs font-semibold text-white hover:bg-stone-800 disabled:opacity-50 dark:bg-white dark:text-stone-950"
                >
                  {aiLoading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  Explain Move with AI
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onAskCoach({
                      openingName: 'PGN Game Review',
                      eco: '',
                      fen: activePlyReview.fenBefore,
                      moveHistory: moves.slice(0, activePlyReview.ply - 1),
                      evalSummary: activePlyReview.summary,
                      bestMove: activePlyReview.bestMoveSan,
                      pvLine: activePlyReview.pv.join(' '),
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold text-stone-800 hover:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <Brain className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  Open in Coach
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right: Eval Chart + Accuracy Summary + Move Table + AI Notes */}
        <div className="space-y-5 lg:col-span-7">
          {/* Accuracy Summary */}
          {reviewedPlies.length > 0 && (
            <div className="glass-panel rounded-2xl p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-6">
                  <div>
                    <div className="text-[11px] font-mono uppercase tracking-wider text-stone-500 dark:text-slate-400">
                      White Accuracy
                    </div>
                    <div className="font-display text-2xl font-bold tabular-nums text-stone-950 dark:text-white">
                      {summary.white.accuracy}%
                    </div>
                    <div className="mt-0.5 font-mono text-[11px] text-stone-500 dark:text-slate-400">
                      {summary.white.best} best · {summary.white.inaccuracy} inac ·{' '}
                      {summary.white.mistake} mist · {summary.white.blunder} blund
                    </div>
                  </div>

                  <div className="h-10 w-px bg-stone-200 dark:bg-slate-800" />

                  <div>
                    <div className="text-[11px] font-mono uppercase tracking-wider text-stone-500 dark:text-slate-400">
                      Black Accuracy
                    </div>
                    <div className="font-display text-2xl font-bold tabular-nums text-stone-950 dark:text-white">
                      {summary.black.accuracy}%
                    </div>
                    <div className="mt-0.5 font-mono text-[11px] text-stone-500 dark:text-slate-400">
                      {summary.black.best} best · {summary.black.inaccuracy} inac ·{' '}
                      {summary.black.mistake} mist · {summary.black.blunder} blund
                    </div>
                  </div>
                </div>

                {summary.biggestTurningPoint && (
                  <button
                    type="button"
                    onClick={() => setSelectedPly(summary.biggestTurningPoint!.ply)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-500/15 dark:text-rose-300"
                  >
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Turning Point: {summary.biggestTurningPoint.moveNumber}
                    {summary.biggestTurningPoint.mover === 'w' ? '.' : '...'}
                    {summary.biggestTurningPoint.san}
                  </button>
                )}
              </div>

              {/* Evaluation Swing Chart */}
              <div className="mt-4 h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={chartData}
                    onClick={(state) => {
                      const activeLabel = state?.activeTooltipIndex;
                      if (typeof activeLabel === 'number' && chartData[activeLabel]) {
                        setSelectedPly(chartData[activeLabel].ply);
                      }
                    }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke={darkMode ? '#1e293b' : '#e7e5e4'}
                    />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 10, fill: darkMode ? '#94a3b8' : '#78716c' }}
                      interval="preserveStartEnd"
                    />
                    <YAxis
                      domain={[-8, 8]}
                      tick={{ fontSize: 10, fill: darkMode ? '#94a3b8' : '#78716c' }}
                      width={30}
                    />
                    <ReferenceLine y={0} stroke={darkMode ? '#475569' : '#a8a29e'} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: darkMode ? '#0f172a' : '#ffffff',
                        borderColor: darkMode ? '#334155' : '#e7e5e4',
                        borderRadius: '0.75rem',
                        fontSize: '12px',
                      }}
                      formatter={(value) => [`${value} pawns`, 'Eval']}
                    />
                    <Area
                      type="monotone"
                      dataKey="evalPawns"
                      stroke="#10b981"
                      strokeWidth={2}
                      fill="#10b981"
                      fillOpacity={0.18}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* Inline AI Turning-Point Explanation */}
          {(aiText || aiLoading || aiError) && (
            <div className="glass-panel rounded-2xl p-5">
              <div className="mb-2 flex items-center justify-between border-b border-stone-200/80 pb-2 dark:border-slate-800">
                <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-emerald-800 dark:text-emerald-400">
                  <Brain className="h-3.5 w-3.5" />
                  AI Coach Turning-Point Breakdown
                </span>
                {aiLoading && (
                  <button
                    type="button"
                    onClick={() => aiAbortRef.current?.abort()}
                    className="text-xs font-semibold text-rose-600 hover:underline dark:text-rose-400"
                  >
                    Stop
                  </button>
                )}
              </div>
              {aiError ? (
                <p className="text-xs text-rose-600 dark:text-rose-400">{aiError}</p>
              ) : (
                <CoachMessageContent text={aiText} streaming={aiLoading} />
              )}
            </div>
          )}

          {/* Move-by-Move Review Table */}
          <div className="glass-panel rounded-2xl p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="inline-flex items-center gap-1.5 font-display text-sm font-semibold text-stone-950 dark:text-white">
                <FileSearch className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
                Move-by-Move Evaluation
              </h2>
              <span className="font-mono text-xs text-stone-500 dark:text-slate-400">
                {reviewedPlies.length > 0
                  ? `${reviewedPlies.length} plies analyzed`
                  : `${moves.length} plies loaded`}
              </span>
            </div>

            {reviewedPlies.length === 0 ? (
              <div className="rounded-xl border border-dashed border-stone-300 p-6 text-center text-xs text-stone-500 dark:border-slate-800 dark:text-slate-400">
                Click <strong>Analyze Game</strong> or choose a sample PGN above to evaluate every move with Stockfish 19.
              </div>
            ) : (
              <div className="max-h-[300px] space-y-1.5 overflow-y-auto pr-1">
                {reviewedPlies.map((p) => {
                  const isSelected = clampedPly === p.ply;
                  const style = CLASSIFICATION_STYLES[p.classification];
                  return (
                    <button
                      key={p.ply}
                      type="button"
                      onClick={() => setSelectedPly(p.ply)}
                      className={cn(
                        'flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-2 text-left text-xs transition-colors',
                        isSelected
                          ? 'border-emerald-600/50 bg-emerald-500/10 dark:border-emerald-500/50'
                          : 'border-stone-200/80 bg-white/70 hover:border-stone-400 dark:border-slate-800 dark:bg-slate-950/40 dark:hover:border-slate-700'
                      )}
                    >
                      <div className="flex items-center gap-2.5 font-mono">
                        <span className="w-16 font-semibold text-stone-900 dark:text-white">
                          {p.moveNumber}
                          {p.mover === 'w' ? '.' : '...'} {p.san}
                        </span>
                        <span className={cn('rounded px-1.5 py-0.5 text-[10px] font-semibold', style.badge)}>
                          {style.label}
                        </span>
                        {p.classification !== 'best' && p.bestMoveSan && (
                          <span className="text-[11px] text-stone-500 dark:text-slate-400">
                            Best: <strong className="text-cyan-700 dark:text-cyan-300">{p.bestMoveSan}</strong>
                          </span>
                        )}
                      </div>
                      <span className="font-mono font-semibold tabular-nums text-stone-700 dark:text-slate-300">
                        {p.evalLabel}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
