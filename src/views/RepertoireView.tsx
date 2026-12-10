import React, { useMemo, useState } from 'react';
import { Chess } from 'chess.js';
import {
  AlertCircle,
  Bookmark,
  Check,
  Download,
  GitBranch,
  Play,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import { OPENINGS } from '../chess/openings';
import { formatMovesToPgn, getFenFromMoves, parsePgnMoves } from '../chess/evaluator';
import type { OpeningData, RepertoireLine, SideColor } from '../chess/types';
import { InteractiveChessboard } from '../components/InteractiveChessboard';
import { useProgress } from '../context/ProgressContext';
import { cn, playChessSound } from '../lib/utils';

interface RepertoireViewProps {
  onTrainCustomLine: (line: RepertoireLine) => void;
  onOpenOpening: (opening: OpeningData) => void;
}

interface PrefixNode {
  san: string;
  ply: number;
  lineNames: string[];
  children: Map<string, PrefixNode>;
}

function buildRepertoireTree(lines: RepertoireLine[]): PrefixNode[] {
  const root = new Map<string, PrefixNode>();
  for (const line of lines) {
    let cursor = root;
    line.moves.forEach((san, idx) => {
      let node = cursor.get(san);
      if (!node) {
        node = { san, ply: idx, lineNames: [], children: new Map() };
        cursor.set(san, node);
      }
      if (!node.lineNames.includes(line.name)) {
        node.lineNames.push(line.name);
      }
      cursor = node.children;
    });
  }
  return Array.from(root.values());
}

export const RepertoireView: React.FC<RepertoireViewProps> = ({
  onTrainCustomLine,
  onOpenOpening,
}) => {
  const { progress, addRepertoireLine, deleteRepertoireLine } = useProgress();

  const [activeSide, setActiveSide] = useState<SideColor>('white');
  const [weakOnly, setWeakOnly] = useState(false);
  const [selectedLineId, setSelectedLineId] = useState<string | null>(null);
  const [showBuilder, setShowBuilder] = useState(false);
  const [showImport, setShowImport] = useState(false);

  // Custom line builder state
  const [builderMoves, setBuilderMoves] = useState<string[]>([]);
  const [builderName, setBuilderName] = useState('');
  const [builderEco, setBuilderEco] = useState('C50');
  const [builderNotes, setBuilderNotes] = useState('');
  const [builderError, setBuilderError] = useState<string | null>(null);

  // Import PGN state
  const [importName, setImportName] = useState('');
  const [importPgn, setImportPgn] = useState('');
  const [importEco, setImportEco] = useState('B20');
  const [importError, setImportError] = useState<string | null>(null);
  const [copiedPgn, setCopiedPgn] = useState(false);

  const sideLines = useMemo(() => {
    return progress.repertoires.filter((line) => {
      if (line.color !== activeSide) return false;
      if (weakOnly && line.masteryScore >= 75) return false;
      return true;
    });
  }, [progress.repertoires, activeSide, weakOnly]);

  const selectedLine = useMemo(() => {
    return sideLines.find((l) => l.id === selectedLineId) ?? sideLines[0] ?? null;
  }, [sideLines, selectedLineId]);

  const prefixTree = useMemo(() => buildRepertoireTree(sideLines), [sideLines]);

  const bookmarkedOpenings = useMemo(
    () => OPENINGS.filter((o) => progress.bookmarkedOpeningIds.includes(o.id)),
    [progress.bookmarkedOpeningIds]
  );

  const builderFen = useMemo(() => getFenFromMoves(builderMoves), [builderMoves]);

  const handleBuilderBoardMove = ({ from, to, promotion }: { from: string; to: string; promotion?: string }) => {
    const c = new Chess(builderFen);
    const move = c.move({ from, to, promotion: promotion ?? 'q' });
    if (!move) return false;
    playChessSound(move.captured ? 'capture' : 'move', progress.soundEnabled);
    setBuilderMoves((prev) => [...prev, move.san].slice(0, 60));
    setBuilderError(null);
    return true;
  };

  const handleSaveCustomLine = (e: React.FormEvent) => {
    e.preventDefault();
    if (!builderName.trim()) {
      setBuilderError('Please enter a name for your opening line.');
      return;
    }
    if (builderMoves.length < 2) {
      setBuilderError('Play at least 2 moves on the chessboard before saving.');
      return;
    }
    const created = addRepertoireLine({
      name: builderName,
      color: activeSide,
      eco: builderEco,
      openingId: 'custom',
      moves: builderMoves,
      notes: builderNotes,
    });
    setSelectedLineId(created.id);
    setBuilderMoves([]);
    setBuilderName('');
    setBuilderNotes('');
    setBuilderError(null);
    setShowBuilder(false);
  };

  const handleImportPgnSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!importName.trim()) {
      setImportError('Please provide a title for the imported repertoire line.');
      return;
    }
    const parsed = parsePgnMoves(importPgn);
    if (!parsed.ok) {
      setImportError(parsed.error);
      return;
    }
    const created = addRepertoireLine({
      name: importName,
      color: activeSide,
      eco: importEco,
      openingId: 'imported',
      moves: parsed.moves,
      notes: 'Imported from PGN',
    });
    setSelectedLineId(created.id);
    setImportName('');
    setImportPgn('');
    setImportError(null);
    setShowImport(false);
  };

  const handleExportPgn = () => {
    const content = sideLines
      .map(
        (l) =>
          `[Event "OpeningIQ ${activeSide === 'white' ? 'White' : 'Black'} Repertoire"]\n[Opening "${l.name}"]\n[ECO "${l.eco}"]\n\n${l.pgn} *\n`
      )
      .join('\n');
    if (navigator.clipboard) {
      navigator.clipboard.writeText(content).catch(() => {});
    }
    const blob = new Blob([content], { type: 'application/x-chess-pgn' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `openingiq-${activeSide}-repertoire.pgn`;
    a.click();
    URL.revokeObjectURL(url);
    setCopiedPgn(true);
    window.setTimeout(() => setCopiedPgn(false), 2500);
  };

  const renderPrefixTree = (nodes: PrefixNode[]): React.ReactNode => (
    <ul className="space-y-1">
      {nodes.map((n) => {
        const moveNum = Math.floor(n.ply / 2) + 1;
        const label = n.ply % 2 === 0 ? `${moveNum}. ${n.san}` : `${moveNum}... ${n.san}`;
        const children = Array.from(n.children.values());
        return (
          <li key={`${n.ply}-${n.san}`} className="border-l border-slate-300/70 pl-3 dark:border-slate-700/80">
            <div className="flex items-center gap-2 py-0.5 text-xs">
              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono font-semibold text-slate-800 dark:bg-slate-800 dark:text-emerald-300">
                {label}
              </span>
              {children.length === 0 && (
                <span className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                  {n.lineNames.join(', ')}
                </span>
              )}
            </div>
            {children.length > 0 && renderPrefixTree(children)}
          </li>
        );
      })}
    </ul>
  );

  return (
    <div className="mx-auto max-w-7xl px-6 py-8 lg:px-10">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            My Repertoire
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Organize your White and Black opening lines, build custom branches on the board, and import/export PGN.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setShowImport(false);
              setShowBuilder((b) => !b);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-stone-950 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-stone-800 dark:bg-white dark:text-stone-950 dark:hover:bg-stone-200 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            {showBuilder ? 'Close Builder' : 'New Custom Line'}
          </button>
          <button
            type="button"
            onClick={() => {
              setShowBuilder(false);
              setShowImport((i) => !i);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-xs font-semibold text-stone-800 transition-colors hover:border-stone-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 whitespace-nowrap"
          >
            <Upload className="h-3.5 w-3.5" />
            Import PGN
          </button>
          <button
            type="button"
            onClick={handleExportPgn}
            disabled={sideLines.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-xs font-semibold text-stone-800 transition-colors hover:border-emerald-800/50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 whitespace-nowrap"
          >
            {copiedPgn ? <Check className="h-3.5 w-3.5 text-emerald-800 dark:text-emerald-400" /> : <Download className="h-3.5 w-3.5" />}
            {copiedPgn ? 'Exported PGN' : 'Export PGN'}
          </button>
        </div>
      </div>

      {/* Side Switcher + Weak Lines Filter */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 rounded-xl bg-stone-200/80 p-1 dark:bg-slate-900">
          {(['white', 'black'] as const).map((side) => {
            const count = progress.repertoires.filter((r) => r.color === side).length;
            return (
              <button
                key={side}
                type="button"
                onClick={() => setActiveSide(side)}
                className={cn(
                  'rounded-lg px-4 py-2 text-xs font-semibold capitalize transition-colors whitespace-nowrap',
                  activeSide === side
                    ? 'bg-stone-950 text-white shadow-sm dark:bg-white dark:text-stone-950'
                    : 'text-stone-600 hover:text-stone-950 dark:text-slate-400 dark:hover:text-white'
                )}
              >
                {side} Repertoire ({count})
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setWeakOnly((w) => !w)}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors',
            weakOnly
              ? 'border-amber-500/50 bg-amber-500/15 text-amber-700 dark:text-amber-300'
              : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
          )}
        >
          <AlertCircle className="h-3.5 w-3.5" />
          Review Weak Lines (&lt;75% mastery)
        </button>
      </div>

      {/* CUSTOM LINE BUILDER DRAWER */}
      {showBuilder && (
        <form
          onSubmit={handleSaveCustomLine}
          className="glass-panel mb-6 grid gap-6 rounded-2xl p-6 lg:grid-cols-12"
        >
          <div className="lg:col-span-5">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-900 dark:text-white">
                Play moves on the board ({activeSide} perspective)
              </span>
              <button
                type="button"
                onClick={() => setBuilderMoves([])}
                className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Clear
              </button>
            </div>
            <InteractiveChessboard
              fen={builderFen}
              orientation={activeSide}
              interactive
              theme={progress.boardTheme}
              onMove={handleBuilderBoardMove}
            />
          </div>
          <div className="space-y-4 lg:col-span-7">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Create Custom {activeSide === 'white' ? 'White' : 'Black'} Opening Line
            </h2>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Line Name
                </label>
                <input
                  type="text"
                  value={builderName}
                  onChange={(e) => setBuilderName(e.target.value)}
                  placeholder="e.g., Vienna Gambit vs 2...Nf6"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  ECO Code
                </label>
                <input
                  type="text"
                  value={builderEco}
                  onChange={(e) => setBuilderEco(e.target.value)}
                  placeholder="C25"
                  maxLength={8}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                Recorded Sequence ({builderMoves.length} plies)
              </label>
              <div className="min-h-[2.75rem] rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-emerald-300">
                {builderMoves.length > 0
                  ? formatMovesToPgn(builderMoves)
                  : 'Click or drag pieces on the board to record your moves...'}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                Strategic Notes
              </label>
              <textarea
                rows={3}
                value={builderNotes}
                onChange={(e) => setBuilderNotes(e.target.value)}
                placeholder="Key plans, typical tactics, or reminders..."
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>

            {builderError && (
              <p className="text-xs font-medium text-rose-500">{builderError}</p>
            )}

            <div className="flex items-center gap-3">
              <button
                type="submit"
                className="rounded-xl bg-stone-950 px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-stone-800 dark:bg-white dark:text-stone-950"
              >
                Save to {activeSide === 'white' ? 'White' : 'Black'} Repertoire
              </button>
              <button
                type="button"
                onClick={() => setShowBuilder(false)}
                className="rounded-xl border border-slate-300 px-4 py-2.5 text-xs font-medium text-slate-600 dark:border-slate-700 dark:text-slate-300"
              >
                Cancel
              </button>
            </div>
          </div>
        </form>
      )}

      {/* IMPORT PGN DRAWER */}
      {showImport && (
        <form onSubmit={handleImportPgnSubmit} className="glass-panel mb-6 space-y-4 rounded-2xl p-6">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Import PGN into {activeSide === 'white' ? 'White' : 'Black'} Repertoire
          </h2>
          <div className="grid gap-3 sm:grid-cols-3">
            <input
              type="text"
              value={importName}
              onChange={(e) => setImportName(e.target.value)}
              placeholder="Line name (e.g., Slav Mainline)"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none sm:col-span-2 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
            <input
              type="text"
              value={importEco}
              onChange={(e) => setImportEco(e.target.value)}
              placeholder="ECO (e.g., D15)"
              maxLength={8}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>
          <textarea
            rows={4}
            value={importPgn}
            onChange={(e) => setImportPgn(e.target.value)}
            placeholder="Paste PGN or SAN moves, e.g.: 1. d4 d5 2. c4 c6 3. Nf3 Nf6 4. Nc3 dxc4"
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
          />
          {importError && <p className="text-xs font-medium text-rose-500">{importError}</p>}
          <div className="flex items-center gap-3">
            <button
              type="submit"
              className="rounded-xl bg-emerald-800 px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-900"
            >
              Validate & Import PGN
            </button>
            <button
              type="button"
              onClick={() => setShowImport(false)}
              className="rounded-xl border border-slate-300 px-4 py-2.5 text-xs font-medium text-slate-600 dark:border-slate-700 dark:text-slate-300"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* MAIN REPERTOIRE GRID */}
      <div className="grid items-start gap-6 lg:grid-cols-12">
        {/* Saved Lines List */}
        <div className="space-y-3 lg:col-span-5">
          {sideLines.length === 0 ? (
            <div className="glass-panel rounded-2xl p-8 text-center">
              <p className="font-display text-base font-bold text-slate-900 dark:text-white">
                No {weakOnly ? 'weak ' : ''}{activeSide} lines yet
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Build a custom line on the board or import a PGN sequence to start tracking mastery.
              </p>
            </div>
          ) : (
            sideLines.map((line) => {
              const active = selectedLine?.id === line.id;
              return (
                <div
                  key={line.id}
                  className={cn(
                    'rounded-2xl border p-4 transition-all',
                    active
                      ? 'border-emerald-800/45 bg-emerald-50/70 dark:border-emerald-500/50 dark:bg-emerald-500/10'
                      : 'glass-panel hover:border-stone-400 dark:hover:border-slate-700'
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedLineId(line.id)}
                      className="text-left"
                    >
                      <div className="font-display text-sm font-bold text-slate-900 dark:text-white">
                        {line.name}
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-mono text-emerald-600 dark:text-emerald-400">{line.eco}</span>
                        {' · '}
                        {line.moves.length} plies
                        {' · '}
                        Mastery {line.masteryScore}%
                      </p>
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete repertoire line ${line.name}`}
                      onClick={() => deleteRepertoireLine(line.id)}
                      className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-rose-500/15 hover:text-rose-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <p className="mt-2 truncate font-mono text-[11px] text-slate-600 dark:text-slate-300">
                    {line.pgn}
                  </p>

                  <div className="mt-3 flex items-center justify-between border-t border-slate-200/70 pt-2.5 dark:border-slate-800/80">
                    <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      Next review: {line.nextReviewAt}
                    </span>
                    <button
                      type="button"
                      onClick={() => onTrainCustomLine(line)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 hover:text-emerald-500 dark:text-emerald-400"
                    >
                      <Play className="h-3 w-3" />
                      Drill Line
                    </button>
                  </div>
                </div>
              );
            })
          )}

          {/* Bookmarked Openings Shortcut */}
          <div className="glass-panel rounded-2xl p-4">
            <h3 className="mb-2.5 inline-flex items-center gap-1.5 font-display text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <Bookmark className="h-3.5 w-3.5 text-emerald-500" />
              Bookmarked Openings ({bookmarkedOpenings.length})
            </h3>
            <div className="space-y-1.5">
              {bookmarkedOpenings.map((op) => (
                <button
                  key={op.id}
                  type="button"
                  onClick={() => onOpenOpening(op)}
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs text-slate-700 transition-colors hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <span className="font-medium">{op.name}</span>
                  <span className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400">{op.eco}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Selected Line Preview + Branching Repertoire Tree */}
        <div className="space-y-6 lg:col-span-7">
          {selectedLine && (
            <div className="glass-panel grid gap-5 rounded-2xl p-5 sm:grid-cols-12">
              <div className="sm:col-span-6">
                <InteractiveChessboard
                  fen={getFenFromMoves(selectedLine.moves)}
                  orientation={selectedLine.color}
                  interactive={false}
                  theme={progress.boardTheme}
                />
              </div>
              <div className="flex flex-col justify-between sm:col-span-6">
                <div>
                  <span className="font-mono text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                    {selectedLine.eco} · {selectedLine.color === 'white' ? 'White Line' : 'Black Line'}
                  </span>
                  <h2 className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-white">
                    {selectedLine.name}
                  </h2>
                  <p className="mt-2 rounded-xl bg-slate-100 p-3 font-mono text-xs text-slate-700 dark:bg-slate-950/70 dark:text-slate-300">
                    {selectedLine.pgn}
                  </p>
                  {selectedLine.notes && (
                    <p className="mt-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      {selectedLine.notes}
                    </p>
                  )}
                </div>

                <div className="mt-4 pt-3">
                  <button
                    type="button"
                    onClick={() => onTrainCustomLine(selectedLine)}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-stone-950 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-stone-800 dark:bg-white dark:text-stone-950"
                  >
                    <Play className="h-3.5 w-3.5" />
                    Practice This Repertoire Line
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Branching Tree Visualization */}
          <div className="glass-panel rounded-2xl p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="inline-flex items-center gap-1.5 font-display text-sm font-semibold text-stone-950 dark:text-white">
                <GitBranch className="h-4 w-4 text-emerald-800 dark:text-emerald-400" />
                {activeSide === 'white' ? 'White' : 'Black'} Repertoire Branching Tree
              </h3>
              <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                {sideLines.length} lines merged
              </span>
            </div>
            {prefixTree.length > 0 ? (
              <div className="max-h-[300px] overflow-y-auto pr-2">{renderPrefixTree(prefixTree)}</div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Add lines to visualize your branching move tree here.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
