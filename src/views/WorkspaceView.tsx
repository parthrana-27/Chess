import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { Chess } from 'chess.js';
import {
  AlertTriangle,
  ArrowLeftRight,
  Bookmark,
  Box,
  Brain,
  Check,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Eye,
  EyeOff,
  GitBranch,
  Grid2x2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Swords,
} from 'lucide-react';
import { OPENINGS } from '../chess/openings';
import {
  findPathToNode,
  formatMovesToPgn,
  getMainLineNodes,
} from '../chess/evaluator';
import { useStockfishEvaluation } from '../chess/useStockfishEvaluation';
import type { BoardArrow, MoveNode, OpeningData, SideColor } from '../chess/types';
import { EngineAnalysisCard, type StockfishDepthOption } from '../components/EngineAnalysisCard';
import { InteractiveChessboard } from '../components/InteractiveChessboard';

const Chess3DScene = lazy(() =>
  import('../components/Chess3DScene').then((m) => ({ default: m.Chess3DScene }))
);
import { useProgress } from '../context/ProgressContext';
import { cn, formatEvalScore, playChessSound } from '../lib/utils';

interface WorkspaceViewProps {
  opening: OpeningData;
  onSelectOpening: (opening: OpeningData) => void;
  onTrainOpening: (opening: OpeningData) => void;
  onAskCoach: (context: {
    openingName: string;
    eco: string;
    fen: string;
    moveHistory: string[];
    evalSummary: string;
    bestMove: string;
    pvLine: string;
  }) => void;
}

export const WorkspaceView: React.FC<WorkspaceViewProps> = ({
  opening,
  onSelectOpening,
  onTrainOpening,
  onAskCoach,
}) => {
  const { progress, darkMode, toggleBookmark, addRepertoireLine } = useProgress();

  const mainLine = useMemo(() => getMainLineNodes(opening.tree), [opening]);
  const taggedVariations = useMemo(() => {
    const items: Array<{ id: string; tag: string; san: string }> = [];
    const walk = (nodes: MoveNode[]) => {
      for (const n of nodes) {
        if (n.tag && !items.some((i) => i.tag === n.tag)) {
          items.push({ id: n.id, tag: n.tag, san: n.san });
        }
        if (n.children) walk(n.children);
      }
    };
    walk(opening.tree);
    return items.slice(0, 6);
  }, [opening]);
  const [activePath, setActivePath] = useState<MoveNode[]>(mainLine);
  const [plyIndex, setPlyIndex] = useState<number>(Math.min(4, mainLine.length));
  const [freeMoves, setFreeMoves] = useState<string[] | null>(null);
  const [orientation, setOrientation] = useState<SideColor>(opening.color);
  const [boardMode, setBoardMode] = useState<'2d' | '3d'>('2d');
  const [autoplay, setAutoplay] = useState(false);
  const [showArrows, setShowArrows] = useState(true);
  const [engineEnabled, setEngineEnabled] = useState(true);
  const [sfDepth, setSfDepth] = useState<StockfishDepthOption>(14);
  const [savedNotice, setSavedNotice] = useState(false);

  // Sync when opening changes
  useEffect(() => {
    const ml = getMainLineNodes(opening.tree);
    setActivePath(ml);
    setPlyIndex(Math.min(4, ml.length));
    setFreeMoves(null);
    setOrientation(opening.color);
    setAutoplay(false);
    setSavedNotice(false);
  }, [opening]);

  // Autoplay loop
  useEffect(() => {
    if (!autoplay) return;
    const timer = window.setInterval(() => {
      setPlyIndex((prev) => {
        if (prev >= activePath.length) {
          setAutoplay(false);
          return prev;
        }
        return prev + 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [autoplay, activePath.length]);

  // Keyboard navigation (Left/Right arrows, F to flip)
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      if (e.key === 'ArrowLeft') {
        setAutoplay(false);
        setFreeMoves(null);
        setPlyIndex((p) => Math.max(0, p - 1));
      } else if (e.key === 'ArrowRight') {
        setAutoplay(false);
        setFreeMoves(null);
        setPlyIndex((p) => Math.min(activePath.length, p + 1));
      } else if (e.key === 'f' || e.key === 'F') {
        setOrientation((o) => (o === 'white' ? 'black' : 'white'));
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [activePath.length]);

  const currentMoves = useMemo(() => {
    if (freeMoves) return freeMoves;
    return activePath.slice(0, plyIndex).map((n) => n.san);
  }, [freeMoves, activePath, plyIndex]);

  const { fen, lastMove, chessStatus, turn } = useMemo(() => {
    const c = new Chess();
    let last: { from: string; to: string } | null = null;
    for (const san of currentMoves) {
      const m = c.move(san);
      if (m) last = { from: m.from, to: m.to };
    }
    let status = '';
    if (c.isCheckmate()) status = 'Checkmate';
    else if (c.isStalemate()) status = 'Stalemate';
    else if (c.isDraw()) status = 'Draw';
    else if (c.inCheck()) status = 'Check';
    return { fen: c.fen(), lastMove: last, chessStatus: status, turn: c.turn() };
  }, [currentMoves]);

  const activeNode: MoveNode | null =
    !freeMoves && plyIndex > 0 ? activePath[plyIndex - 1] ?? null : null;

  // Live Stockfish 19 chess engine evaluation (with instant heuristic baseline)
  const { evaluation, analyzing: sfAnalyzing } = useStockfishEvaluation(fen, {
    enabled: engineEnabled,
    depth: sfDepth,
    multiPv: 3,
  });

  const boardArrows: BoardArrow[] = useMemo(() => {
    if (!showArrows) return [];
    const list: BoardArrow[] = [...(activeNode?.arrows ?? [])];
    if (engineEnabled && evaluation?.bestMoveFrom && evaluation?.bestMoveTo) {
      list.push({
        from: evaluation.bestMoveFrom,
        to: evaluation.bestMoveTo,
        color: 'cyan',
      });
    }
    return list;
  }, [showArrows, activeNode, engineEnabled, evaluation]);

  const evalWhitePercent = useMemo(() => {
    if (!evaluation) return 50;
    if (evaluation.mateIn !== null) {
      const whiteFavored =
        evaluation.mateIn === 0 ? evaluation.centipawns >= 0 : evaluation.mateIn > 0;
      return whiteFavored ? 96 : 4;
    }
    const clamped = Math.max(-600, Math.min(600, evaluation.centipawns));
    return Math.round(50 + (clamped / 600) * 44);
  }, [evaluation]);

  const handleBoardMove = ({ from, to, promotion }: { from: string; to: string; promotion?: string }) => {
    setAutoplay(false);
    const c = new Chess(fen);
    const played = c.move({ from, to, promotion: promotion ?? 'q' });
    if (!played) return false;

    playChessSound(
      c.inCheck() ? 'check' : played.captured ? 'capture' : 'move',
      progress.soundEnabled
    );

    // Check if this move follows an existing child in our opening tree
    if (!freeMoves) {
      const nextCandidates = plyIndex === 0 ? opening.tree : activePath[plyIndex - 1]?.children ?? [];
      const matched = nextCandidates.find((node) => node.san === played.san);
      if (matched) {
        const prefix = activePath.slice(0, plyIndex);
        const tail = getMainLineNodes([matched]);
        setActivePath([...prefix, ...tail]);
        setPlyIndex(plyIndex + 1);
        return true;
      }
    }

    setFreeMoves([...currentMoves, played.san]);
    return true;
  };

  const handlePlaySanMove = (san: string) => {
    const c = new Chess(fen);
    try {
      const m = c.move(san);
      if (!m) return;
      handleBoardMove({ from: m.from, to: m.to, promotion: m.promotion });
    } catch {
      // Ignore illegal candidate click
    }
  };

  const handleJumpToTreeNode = (nodeId: string) => {
    setAutoplay(false);
    setFreeMoves(null);
    const pathToNode = findPathToNode(opening.tree, nodeId);
    if (!pathToNode) return;
    const last = pathToNode[pathToNode.length - 1];
    const continuation = last.children ? getMainLineNodes(last.children) : [];
    setActivePath([...pathToNode, ...continuation]);
    setPlyIndex(pathToNode.length);
  };

  const handleSaveToRepertoire = () => {
    const movesToSave = currentMoves.length > 0 ? currentMoves : opening.startingMoves;
    addRepertoireLine({
      name: `${opening.name}${activeNode?.tag ? ` — ${activeNode.tag}` : ''}`,
      color: opening.color,
      eco: opening.eco,
      openingId: opening.id,
      moves: movesToSave,
      notes: activeNode?.explanation || opening.tagline,
    });
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2500);
  };

  const isBookmarked = progress.bookmarkedOpeningIds.includes(opening.id);

  // Recursive move tree renderer
  const renderTree = (nodes: MoveNode[], depth = 0): React.ReactNode => {
    return nodes.map((node, idx) => {
      const moveNumber = Math.floor(depth / 2) + 1;
      const isWhiteMove = depth % 2 === 0;
      const isSelected = !freeMoves && activeNode?.id === node.id;
      const isSideline = idx > 0;

      return (
        <div key={node.id} className={cn(isSideline && 'mt-1.5 border-l border-violet-500/35 pl-2.5')}>
          <div className="flex flex-wrap items-center gap-1.5 py-0.5">
            {isSideline && (
              <span className="font-mono text-[10px] font-medium text-violet-500 dark:text-violet-400">
                Branch
              </span>
            )}
            <button
              type="button"
              onClick={() => handleJumpToTreeNode(node.id)}
              className={cn(
                'rounded-md px-2 py-0.5 font-mono text-xs transition-colors',
                isSelected
                  ? 'bg-emerald-800 font-semibold text-white dark:bg-emerald-500 dark:text-slate-950'
                  : 'bg-stone-100 text-stone-800 hover:bg-emerald-800/12 hover:text-emerald-900 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-emerald-500/20 dark:hover:text-emerald-300'
              )}
            >
              {isWhiteMove ? `${moveNumber}. ` : `${moveNumber}... `}
              {node.san}
            </button>
            {node.tag && (
              <span className="text-[11px] font-medium text-amber-800 dark:text-amber-300">
                {node.tag}
              </span>
            )}
          </div>
          {node.children && node.children.length > 0 && (
            <div className="pl-2">{renderTree(node.children, depth + 1)}</div>
          )}
        </div>
      );
    });
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 lg:px-8">
      {/* Workspace Header Bar */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Switch active chess opening"
            value={opening.id}
            onChange={(e) => {
              const found = OPENINGS.find((o) => o.id === e.target.value);
              if (found) onSelectOpening(found);
            }}
            className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 font-display text-sm font-bold text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          >
            {OPENINGS.map((o) => (
              <option key={o.id} value={o.id}>
                {o.eco} — {o.name} ({o.color === 'white' ? 'White' : 'Black'})
              </option>
            ))}
          </select>

          <span className="text-xs text-slate-500 dark:text-slate-400">
            <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">{opening.eco}</span>
            <span aria-hidden="true"> · </span>
            <span>{opening.style}</span>
            <span aria-hidden="true"> · </span>
            <span>{opening.difficulty}</span>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => toggleBookmark(opening.id)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0',
              isBookmarked
                ? 'border-emerald-800/35 bg-emerald-50 text-emerald-900 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300'
                : 'border-stone-200 bg-white text-stone-700 hover:border-stone-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
            )}
          >
            <Bookmark className={cn('h-3.5 w-3.5', isBookmarked && 'fill-current')} />
            {isBookmarked ? 'Bookmarked' : 'Bookmark'}
          </button>

          <button
            type="button"
            onClick={handleSaveToRepertoire}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:border-violet-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 whitespace-nowrap shrink-0"
          >
            {savedNotice ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Plus className="h-3.5 w-3.5" />}
            {savedNotice ? 'Saved to Repertoire' : 'Save Line'}
          </button>

          <button
            type="button"
            onClick={() =>
              onAskCoach({
                openingName: opening.name,
                eco: opening.eco,
                fen,
                moveHistory: currentMoves,
                evalSummary: evaluation?.summary ?? '0.00 (Balanced)',
                bestMove: evaluation?.bestMoveSan ?? '',
                pvLine: evaluation?.pv.join(' ') ?? '',
              })
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs font-semibold text-stone-800 transition-colors hover:border-stone-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 whitespace-nowrap shrink-0"
          >
            <Brain className="h-3.5 w-3.5 text-emerald-800 dark:text-emerald-400" />
            Ask AI Coach
          </button>

          <button
            type="button"
            onClick={() => onTrainOpening(opening)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-stone-950 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-stone-800 dark:bg-white dark:text-stone-950 dark:hover:bg-stone-200 whitespace-nowrap shrink-0"
          >
            <Swords className="h-3.5 w-3.5" />
            Train Opening
          </button>
        </div>
      </div>

      {/* 3-COLUMN ANALYSIS WORKSPACE */}
      <div className="grid items-start gap-6 xl:grid-cols-12">
        {/* LEFT PANEL: Opening Dossier */}
        <aside className="glass-panel space-y-5 rounded-2xl p-5 xl:col-span-3">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              {opening.name}
            </h2>
            <p className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">
              Recommended Skill: {opening.recommendedLevel}
            </p>
            <p className="mt-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              {opening.overview}
            </p>
          </div>

          <div className="border-t border-slate-200/70 pt-4 dark:border-slate-800/80">
            <h3 className="font-display text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Historical Background
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              {opening.history}
            </p>
          </div>

          <div className="border-t border-slate-200/70 pt-4 dark:border-slate-800/80">
            <h3 className="font-display text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Strategic Objectives
            </h3>
            <ul className="mt-2 space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
              {opening.objectives.map((obj, idx) => (
                <li key={idx} className="flex gap-2">
                  <span className="font-mono text-emerald-500">{idx + 1}.</span>
                  <span>{obj}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="grid gap-3 border-t border-slate-200/70 pt-4 dark:border-slate-800/80">
            <div>
              <h3 className="font-display text-xs font-bold text-emerald-600 dark:text-emerald-400">
                Strengths
              </h3>
              <ul className="mt-1.5 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                {opening.strengths.map((s, i) => (
                  <li key={i}>• {s}</li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="font-display text-xs font-bold text-amber-600 dark:text-amber-400">
                Weaknesses
              </h3>
              <ul className="mt-1.5 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                {opening.weaknesses.map((w, i) => (
                  <li key={i}>• {w}</li>
                ))}
              </ul>
            </div>
          </div>
        </aside>

        {/* CENTER PANEL: Interactive Board + Eval Bar + Transport */}
        <section className="glass-panel rounded-2xl p-4 sm:p-5 xl:col-span-5">
          {/* Status bar + 2D/3D Switcher above board */}
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-stone-900 dark:text-white">
                {turn === 'w' ? 'White to move' : 'Black to move'}
              </span>
              {chessStatus && (
                <span className="font-mono font-semibold text-rose-600">· {chessStatus}</span>
              )}
              {freeMoves && (
                <span className="font-mono text-amber-700 dark:text-amber-400">
                  · Free Analysis
                </span>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              <span className="font-mono text-[11px] tabular-nums text-stone-500 dark:text-slate-400">
                Move {Math.ceil(currentMoves.length / 2)} · Ply {currentMoves.length}
              </span>
              <div
                className="flex items-center rounded-lg border border-stone-200 bg-stone-100 p-0.5 dark:border-slate-700 dark:bg-slate-900"
                role="group"
                aria-label="Board dimension mode"
              >
                <button
                  type="button"
                  onClick={() => setBoardMode('2d')}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors',
                    boardMode === '2d'
                      ? 'bg-white text-stone-950 shadow-sm dark:bg-slate-800 dark:text-white'
                      : 'text-stone-500 hover:text-stone-900 dark:text-slate-400'
                  )}
                >
                  <Grid2x2 className="h-3 w-3" />
                  2D
                </button>
                <button
                  type="button"
                  onClick={() => setBoardMode('3d')}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors',
                    boardMode === '3d'
                      ? 'bg-stone-950 text-white shadow-sm dark:bg-emerald-600 dark:text-white'
                      : 'text-stone-500 hover:text-stone-900 dark:text-slate-400'
                  )}
                >
                  <Box className="h-3 w-3" />
                  3D
                </button>
              </div>
            </div>
          </div>

          <div className="flex items-stretch gap-3">
            {/* Vertical Engine Evaluation Bar */}
            {engineEnabled && evaluation && (
              <div
                aria-label={`Engine evaluation ${evaluation.summary}`}
                className="relative flex w-9 shrink-0 flex-col overflow-hidden rounded-lg border border-stone-300 bg-stone-900 dark:border-slate-700"
              >
                <div
                  className="w-full bg-stone-800 transition-all duration-300"
                  style={{ height: `${100 - evalWhitePercent}%` }}
                />
                <div
                  className="w-full bg-stone-100 transition-all duration-300"
                  style={{ height: `${evalWhitePercent}%` }}
                />
                <span
                  className={cn(
                    'pointer-events-none absolute inset-x-0 px-0.5 text-center font-mono text-[10px] font-bold leading-none tabular-nums',
                    evalWhitePercent >= 50
                      ? 'bottom-1.5 text-stone-900'
                      : 'top-1.5 text-stone-100'
                  )}
                >
                  {formatEvalScore(evaluation.centipawns, evaluation.mateIn)}
                </span>
              </div>
            )}

            <div className="flex-1">
              {boardMode === '3d' ? (
                <div className="aspect-square w-full">
                  <Suspense
                    fallback={
                      <div className="flex h-full w-full items-center justify-center rounded-xl border border-stone-200/80 bg-stone-100/70 text-xs font-medium text-stone-500 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
                        Loading 3D Chessboard...
                      </div>
                    }
                  >
                    <Chess3DScene
                      fen={fen}
                      orientation={orientation}
                      interactive
                      lastMove={lastMove}
                      onMove={handleBoardMove}
                      darkBackdrop={darkMode}
                      className="h-full w-full"
                    />
                  </Suspense>
                </div>
              ) : (
                <InteractiveChessboard
                  fen={fen}
                  orientation={orientation}
                  interactive
                  theme={progress.boardTheme}
                  lastMove={lastMove}
                  arrows={boardArrows}
                  highlightedSquares={showArrows ? activeNode?.highlights ?? [] : []}
                  onMove={handleBoardMove}
                />
              )}
            </div>
          </div>

          {/* Transport Controls */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-3.5 dark:border-slate-800/80">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Restart opening sequence"
                onClick={() => {
                  setAutoplay(false);
                  setFreeMoves(null);
                  setPlyIndex(0);
                }}
                className="rounded-lg border border-slate-200 p-2 text-slate-700 transition-colors hover:border-emerald-400 dark:border-slate-700 dark:text-slate-300"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Previous move"
                onClick={() => {
                  setAutoplay(false);
                  if (freeMoves) {
                    setFreeMoves(freeMoves.length > 1 ? freeMoves.slice(0, -1) : null);
                  } else {
                    setPlyIndex((p) => Math.max(0, p - 1));
                  }
                }}
                className="rounded-lg border border-slate-200 p-2 text-slate-700 transition-colors hover:border-emerald-400 dark:border-slate-700 dark:text-slate-300"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label={autoplay ? 'Pause autoplay' : 'Autoplay opening moves'}
                onClick={() => {
                  setFreeMoves(null);
                  if (plyIndex >= activePath.length) setPlyIndex(0);
                  setAutoplay((a) => !a);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-stone-950 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-stone-800 dark:bg-white dark:text-stone-950 whitespace-nowrap"
              >
                {autoplay ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                {autoplay ? 'Pause' : 'Autoplay'}
              </button>
              <button
                type="button"
                aria-label="Next move"
                onClick={() => {
                  setAutoplay(false);
                  setFreeMoves(null);
                  setPlyIndex((p) => Math.min(activePath.length, p + 1));
                }}
                className="rounded-lg border border-slate-200 p-2 text-slate-700 transition-colors hover:border-emerald-400 dark:border-slate-700 dark:text-slate-300"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Flip chessboard orientation"
                onClick={() => setOrientation((o) => (o === 'white' ? 'black' : 'white'))}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:border-emerald-400 dark:border-slate-700 dark:text-slate-300 whitespace-nowrap"
              >
                <ArrowLeftRight className="h-3.5 w-3.5" />
                Flip
              </button>
              <button
                type="button"
                aria-label={showArrows ? 'Hide strategic arrows' : 'Show strategic arrows'}
                onClick={() => setShowArrows((s) => !s)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors whitespace-nowrap',
                  showArrows
                    ? 'border-amber-700/35 bg-amber-50 text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-300'
                    : 'border-stone-200 text-stone-600 dark:border-slate-700 dark:text-slate-400'
                )}
              >
                {showArrows ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                Arrows
              </button>
              <button
                type="button"
                aria-label={engineEnabled ? 'Disable engine analysis' : 'Enable engine analysis'}
                onClick={() => setEngineEnabled((e) => !e)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors whitespace-nowrap',
                  engineEnabled
                    ? 'border-emerald-800/35 bg-emerald-50 text-emerald-900 dark:border-emerald-500/40 dark:bg-emerald-500/10 dark:text-emerald-300'
                    : 'border-stone-200 text-stone-600 dark:border-slate-700 dark:text-slate-400'
                )}
              >
                <Cpu className="h-3.5 w-3.5" />
                Engine
              </button>
            </div>
          </div>

          {/* Current Move Explanation Box */}
          <div className="mt-4 rounded-xl border border-slate-200/80 bg-slate-50/90 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                {freeMoves
                  ? `Custom exploration: ${freeMoves[freeMoves.length - 1]}`
                  : activeNode
                    ? `Move ${Math.ceil(plyIndex / 2)}${plyIndex % 2 === 1 ? '.' : '...'} ${activeNode.san}${activeNode.tag ? ` — ${activeNode.tag}` : ''}`
                    : 'Starting Position'}
              </span>
              {freeMoves && (
                <button
                  type="button"
                  onClick={() => setFreeMoves(null)}
                  className="text-xs font-medium text-violet-500 hover:text-violet-400"
                >
                  Return to Opening Tree
                </button>
              )}
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              {freeMoves
                ? 'You deviated from the annotated opening tree. Use the chess engine readout or Ask AI Coach to evaluate this custom branch.'
                : activeNode?.explanation ??
                  'Step forward with Next or Autoplay, or drag pieces directly on the board to explore variations.'}
            </p>
          </div>
        </section>

        {/* RIGHT PANEL: Move Tree, Engine Readout & Common Mistakes */}
        <aside className="glass-panel space-y-5 rounded-2xl p-5 xl:col-span-4">
          {/* Stockfish 19 MultiPV Engine Readout */}
          {engineEnabled && evaluation && (
            <EngineAnalysisCard
              evaluation={evaluation}
              analyzing={sfAnalyzing}
              targetDepth={sfDepth}
              onSelectDepth={setSfDepth}
              onPlayMove={handlePlaySanMove}
            />
          )}

          {/* Branching Move Tree */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="inline-flex items-center gap-1.5 font-display text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <GitBranch className="h-3.5 w-3.5 text-emerald-500" />
                Interactive Move Tree
              </h3>
              <span className="text-[11px] text-slate-400">Click any move or branch</span>
            </div>
            {taggedVariations.length > 0 && (
              <div className="mb-2.5 flex flex-wrap gap-1.5" role="group" aria-label="Jump to variation">
                {taggedVariations.map((v) => {
                  const isActiveVar = !freeMoves && activeNode?.id === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => handleJumpToTreeNode(v.id)}
                      className={cn(
                        'rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors',
                        isActiveVar
                          ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-cyan-400 hover:text-cyan-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-cyan-500/50 dark:hover:text-cyan-300'
                      )}
                    >
                      {v.tag}
                    </button>
                  );
                })}
              </div>
            )}
            <div className="max-h-[300px] overflow-y-auto rounded-xl border border-slate-200/80 bg-white/70 p-3 dark:border-slate-800 dark:bg-slate-950/50">
              {renderTree(opening.tree, 0)}
            </div>
          </div>

          {/* Current PGN Notation */}
          <div>
            <h3 className="font-display text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Move Notation
            </h3>
            <p className="mt-1.5 rounded-lg bg-slate-100 px-3 py-2 font-mono text-xs text-slate-700 dark:bg-slate-900/90 dark:text-slate-300">
              {currentMoves.length > 0 ? formatMovesToPgn(currentMoves) : '1. ...'}
            </p>
          </div>

          {/* Recommended Continuation */}
          <div className="border-t border-slate-200/70 pt-4 dark:border-slate-800/80">
            <h3 className="font-display text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Recommended Continuation
            </h3>
            <p className="mt-1.5 font-mono text-xs text-emerald-600 dark:text-emerald-400">
              {opening.recommendedContinuation}
            </p>
          </div>

          {/* Common Mistakes & Traps */}
          <div className="border-t border-slate-200/70 pt-4 dark:border-slate-800/80">
            <h3 className="mb-2.5 inline-flex items-center gap-1.5 font-display text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
              <AlertTriangle className="h-3.5 w-3.5" />
              Common Mistakes & Traps
            </h3>
            <div className="space-y-3">
              {opening.commonMistakes.map((mistake, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/50"
                >
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">
                    {mistake.title}
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-rose-600 dark:text-rose-400">
                    Avoid: {mistake.badMove} → <span className="text-emerald-600 dark:text-emerald-400">{mistake.punishment}</span>
                  </p>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                    {mistake.explanation}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};
