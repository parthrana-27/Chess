import React, { useMemo, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import type { BoardArrow, BoardTheme, SideColor } from '../chess/types';
import { ChessPieceSvg } from './ChessPieces';
import { cn } from '../lib/utils';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'] as const;

const PIECE_NAMES: Record<string, string> = {
  p: 'Pawn',
  n: 'Knight',
  b: 'Bishop',
  r: 'Rook',
  q: 'Queen',
  k: 'King',
};

const THEME_SQUARES: Record<BoardTheme, { light: string; dark: string; border: string }> = {
  walnut: {
    light: '#F0E1C8',
    dark: '#8B5E3C',
    border: 'border-stone-300/90 dark:border-stone-700',
  },
  emerald: {
    light: '#EEEED2',
    dark: '#4A7C59',
    border: 'border-stone-300/90 dark:border-emerald-900/60',
  },
  slate: {
    light: '#E2E8F0',
    dark: '#64748B',
    border: 'border-stone-300/90 dark:border-slate-600/60',
  },
  obsidian: {
    light: '#CBD5E1',
    dark: '#334155',
    border: 'border-stone-300/90 dark:border-slate-700/70',
  },
};

const ARROW_COLORS: Record<NonNullable<BoardArrow['color']>, string> = {
  emerald: 'rgba(22, 101, 52, 0.88)',
  violet: 'rgba(154, 91, 37, 0.88)',
  cyan: 'rgba(15, 118, 110, 0.88)',
  amber: 'rgba(180, 83, 9, 0.90)',
  rose: 'rgba(190, 18, 60, 0.88)',
};

function squareToPercent(square: string, orientation: SideColor): { x: number; y: number } {
  const fileIdx = FILES.indexOf(square[0] as (typeof FILES)[number]);
  const rankIdx = RANKS.indexOf(square[1] as (typeof RANKS)[number]);
  const col = orientation === 'white' ? fileIdx : 7 - fileIdx;
  const row = orientation === 'white' ? rankIdx : 7 - rankIdx;
  return { x: col * 12.5 + 6.25, y: row * 12.5 + 6.25 };
}

interface InteractiveChessboardProps {
  fen: string;
  orientation?: SideColor;
  interactive?: boolean;
  mini?: boolean;
  theme?: BoardTheme;
  lastMove?: { from: string; to: string } | null;
  arrows?: BoardArrow[];
  highlightedSquares?: string[];
  feedbackSquare?: { square: string; status: 'correct' | 'wrong' } | null;
  onMove?: (move: { from: string; to: string; promotion?: string }) => boolean | void;
  className?: string;
}

export const InteractiveChessboard: React.FC<InteractiveChessboardProps> = ({
  fen,
  orientation = 'white',
  interactive = true,
  mini = false,
  theme = 'walnut',
  lastMove = null,
  arrows = [],
  highlightedSquares = [],
  feedbackSquare = null,
  onMove,
  className,
}) => {
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [dragOrigin, setDragOrigin] = useState<Square | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{ from: Square; to: Square; color: 'w' | 'b' } | null>(null);

  const chess = useMemo(() => {
    try {
      return new Chess(fen);
    } catch {
      return new Chess();
    }
  }, [fen]);

  const legalTargets = useMemo(() => {
    const activeOrigin = selectedSquare ?? dragOrigin;
    if (!interactive || !activeOrigin) return new Map<string, boolean>();
    const moves = chess.moves({ square: activeOrigin, verbose: true });
    const map = new Map<string, boolean>();
    for (const m of moves) {
      map.set(m.to, Boolean(m.captured));
    }
    return map;
  }, [chess, selectedSquare, dragOrigin, interactive]);

  const checkSquare = useMemo(() => {
    if (!chess.inCheck()) return null;
    const turn = chess.turn();
    const board = chess.board();
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const piece = board[r][c];
        if (piece && piece.type === 'k' && piece.color === turn) {
          return `${FILES[c]}${RANKS[r]}`;
        }
      }
    }
    return null;
  }, [chess]);

  const displayedRanks = orientation === 'white' ? RANKS : [...RANKS].reverse();
  const displayedFiles = orientation === 'white' ? FILES : [...FILES].reverse();
  const colors = THEME_SQUARES[theme];

  const attemptMove = (from: Square, to: Square) => {
    if (!interactive || !onMove) return;
    const piece = chess.get(from);
    if (!piece) return;

    const matchingMoves = chess
      .moves({ square: from, verbose: true })
      .filter((m) => m.to === to);

    if (matchingMoves.length === 0) {
      setSelectedSquare(null);
      setDragOrigin(null);
      return;
    }

    const isPromotion = matchingMoves.some((m) => Boolean(m.promotion));
    if (isPromotion) {
      setPendingPromotion({ from, to, color: piece.color });
      setSelectedSquare(null);
      setDragOrigin(null);
      return;
    }

    onMove({ from, to });
    setSelectedSquare(null);
    setDragOrigin(null);
  };

  const handleSquareClick = (sq: Square) => {
    if (!interactive) return;
    const piece = chess.get(sq);

    if (selectedSquare) {
      if (selectedSquare === sq) {
        setSelectedSquare(null);
        return;
      }
      if (legalTargets.has(sq)) {
        attemptMove(selectedSquare, sq);
        return;
      }
    }

    if (piece && piece.color === chess.turn()) {
      setSelectedSquare(sq);
    } else {
      setSelectedSquare(null);
    }
  };

  const handleDragStart = (sq: Square, e: React.DragEvent) => {
    if (!interactive) {
      e.preventDefault();
      return;
    }
    const piece = chess.get(sq);
    if (!piece || piece.color !== chess.turn()) {
      e.preventDefault();
      return;
    }
    setDragOrigin(sq);
    setSelectedSquare(sq);
    e.dataTransfer.setData('text/plain', sq);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDrop = (targetSq: Square, e: React.DragEvent) => {
    e.preventDefault();
    const fromSq = (e.dataTransfer.getData('text/plain') || dragOrigin) as Square | null;
    if (fromSq && fromSq !== targetSq) {
      attemptMove(fromSq, targetSq);
    }
    setDragOrigin(null);
  };

  return (
    <div
      className={cn(
        'relative aspect-square w-full select-none overflow-hidden rounded-lg border shadow-sm',
        colors.border,
        className
      )}
      data-testid={mini ? 'mini-chessboard' : 'interactive-chessboard'}
    >
      <div className="grid h-full w-full grid-cols-8 grid-rows-8">
        {displayedRanks.map((rank, rIdx) =>
          displayedFiles.map((file, cIdx) => {
            const sq = `${file}${rank}` as Square;
            const isLight = (FILES.indexOf(file) + RANKS.indexOf(rank)) % 2 === 0;
            const piece = chess.get(sq);
            const isSelected = selectedSquare === sq;
            const isLegalTarget = legalTargets.has(sq);
            const isCaptureTarget = legalTargets.get(sq) === true;
            const isLast = lastMove && (lastMove.from === sq || lastMove.to === sq);
            const isHighlighted = highlightedSquares.includes(sq);
            const isCheck = checkSquare === sq;
            const isFeedback = feedbackSquare?.square === sq ? feedbackSquare.status : null;

            const ariaLabel = piece
              ? `Square ${sq}, ${piece.color === 'w' ? 'White' : 'Black'} ${PIECE_NAMES[piece.type]}`
              : `Square ${sq}, empty`;

            const SquareTag = mini ? 'div' : 'button';

            return (
              <SquareTag
                key={sq}
                {...(!mini
                  ? {
                      type: 'button' as const,
                      'aria-label': ariaLabel,
                      onClick: () => handleSquareClick(sq),
                      onDragOver: (e: React.DragEvent) => e.preventDefault(),
                      onDrop: (e: React.DragEvent) => handleDrop(sq, e),
                    }
                  : {})}
                style={{ backgroundColor: isLight ? colors.light : colors.dark }}
                className={cn(
                  'relative flex items-center justify-center p-0 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-400',
                  !mini && interactive && 'cursor-pointer'
                )}
              >
                {/* Last move tint */}
                {isLast && (
                  <span className="pointer-events-none absolute inset-0 bg-amber-400/35" />
                )}

                {/* Strategic highlight */}
                {isHighlighted && (
                  <span className="pointer-events-none absolute inset-0 bg-emerald-700/25 ring-1 ring-inset ring-emerald-700/50" />
                )}

                {/* Selected square */}
                {isSelected && (
                  <span className="pointer-events-none absolute inset-0 bg-amber-500/40 ring-2 ring-inset ring-amber-700" />
                )}

                {/* King in check */}
                {isCheck && (
                  <span className="pointer-events-none absolute inset-0 bg-rose-500/45 ring-2 ring-inset ring-rose-400" />
                )}

                {/* Move feedback overlay */}
                {isFeedback === 'correct' && (
                  <span className="pointer-events-none absolute inset-0 bg-emerald-500/40 ring-2 ring-inset ring-emerald-300" />
                )}
                {isFeedback === 'wrong' && (
                  <span className="pointer-events-none absolute inset-0 bg-rose-500/45 ring-2 ring-inset ring-rose-300" />
                )}

                {/* Coordinates (only on full board) */}
                {!mini && cIdx === 0 && (
                  <span
                    className={cn(
                      'pointer-events-none absolute left-1 top-0.5 font-mono text-[10px] font-semibold leading-none opacity-75',
                      isLight ? 'text-slate-900' : 'text-slate-200'
                    )}
                  >
                    {rank}
                  </span>
                )}
                {!mini && rIdx === 7 && (
                  <span
                    className={cn(
                      'pointer-events-none absolute bottom-0.5 right-1 font-mono text-[10px] font-semibold leading-none opacity-75',
                      isLight ? 'text-slate-900' : 'text-slate-200'
                    )}
                  >
                    {file}
                  </span>
                )}

                {/* Legal move indicator */}
                {isLegalTarget && !isCaptureTarget && (
                  <span className="pointer-events-none absolute z-10 h-[28%] w-[28%] rounded-full bg-stone-900/30" />
                )}
                {isLegalTarget && isCaptureTarget && (
                  <span className="pointer-events-none absolute inset-1 z-10 rounded-full border-[3px] border-stone-900/35" />
                )}

                {/* Chess Piece */}
                {piece && (
                  <div
                    draggable={interactive && !mini && piece.color === chess.turn()}
                    onDragStart={(e) => handleDragStart(sq, e)}
                    onDragEnd={() => setDragOrigin(null)}
                    className={cn(
                      'relative z-10 h-[86%] w-[86%] transition-transform duration-150',
                      interactive && !mini && piece.color === chess.turn() && 'hover:scale-105 active:scale-95'
                    )}
                  >
                    <ChessPieceSvg color={piece.color} type={piece.type} />
                  </div>
                )}
              </SquareTag>
            );
          })
        )}
      </div>

      {/* SVG Strategic Move Arrows */}
      {!mini && arrows.length > 0 && (
        <svg
          viewBox="0 0 100 100"
          className="pointer-events-none absolute inset-0 z-20 h-full w-full"
          aria-hidden="true"
        >
          <defs>
            {(Object.keys(ARROW_COLORS) as Array<NonNullable<BoardArrow['color']>>).map((c) => (
              <marker
                key={c}
                id={`arrowhead-${c}`}
                markerWidth="4"
                markerHeight="4"
                refX="2.5"
                refY="2"
                orient="auto"
              >
                <polygon points="0 0, 4 2, 0 4" fill={ARROW_COLORS[c]} />
              </marker>
            ))}
          </defs>
          {arrows.map((arrow, i) => {
            const from = squareToPercent(arrow.from, orientation);
            const to = squareToPercent(arrow.to, orientation);
            const dx = to.x - from.x;
            const dy = to.y - from.y;
            const len = Math.hypot(dx, dy) || 1;
            const shorten = 2.8;
            const endX = to.x - (dx / len) * shorten;
            const endY = to.y - (dy / len) * shorten;
            const colorKey = arrow.color ?? 'emerald';
            return (
              <line
                key={`${arrow.from}-${arrow.to}-${i}`}
                x1={from.x}
                y1={from.y}
                x2={endX}
                y2={endY}
                stroke={ARROW_COLORS[colorKey]}
                strokeWidth="1.9"
                strokeLinecap="round"
                markerEnd={`url(#arrowhead-${colorKey})`}
              />
            );
          })}
        </svg>
      )}

      {/* Pawn Promotion Picker Modal */}
      {pendingPromotion && (
        <div
          className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm"
          role="dialog"
          aria-label="Choose promotion piece"
        >
          <div className="rounded-xl border border-slate-700 bg-slate-900 p-4 shadow-2xl">
            <p className="mb-3 text-center text-xs font-medium text-slate-300">Promote pawn to</p>
            <div className="flex items-center gap-2">
              {(['q', 'r', 'b', 'n'] as const).map((promoType) => (
                <button
                  key={promoType}
                  type="button"
                  aria-label={`Promote to ${PIECE_NAMES[promoType]}`}
                  onClick={() => {
                    onMove?.({
                      from: pendingPromotion.from,
                      to: pendingPromotion.to,
                      promotion: promoType,
                    });
                    setPendingPromotion(null);
                  }}
                  className="flex h-14 w-14 items-center justify-center rounded-lg border border-slate-700 bg-slate-800 p-2 transition-colors hover:border-emerald-400 hover:bg-slate-700"
                >
                  <ChessPieceSvg color={pendingPromotion.color} type={promoType} />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
