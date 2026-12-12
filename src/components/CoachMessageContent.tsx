import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Compass,
  GitBranch,
  Lightbulb,
  Target,
} from 'lucide-react';
import {
  extractPlayableSan,
  parseCoachSections,
  parseInlineSegments,
  type CoachSectionKind,
} from './coachMessageParser';
import { cn } from '../lib/utils';

interface CoachMessageContentProps {
  text: string;
  streaming?: boolean;
  legalMoves?: Set<string>;
  onPlayMove?: (san: string) => void;
}

const SECTION_STYLES: Record<
  CoachSectionKind,
  {
    wrapper: string;
    heading: string;
    Icon: React.ComponentType<{ className?: string }>;
  }
> = {
  verdict: {
    wrapper: 'rounded-xl border border-emerald-500/25 bg-emerald-500/8 px-3 py-2.5 dark:bg-emerald-500/10',
    heading: 'text-emerald-800 dark:text-emerald-300',
    Icon: CheckCircle2,
  },
  ideas: {
    wrapper: 'space-y-1.5',
    heading: 'text-stone-800 dark:text-slate-200',
    Icon: Lightbulb,
  },
  candidates: {
    wrapper: 'rounded-xl border border-stone-200/80 bg-stone-50/80 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-950/55',
    heading: 'text-cyan-800 dark:text-cyan-300',
    Icon: GitBranch,
  },
  mistake: {
    wrapper: 'rounded-xl border border-amber-500/30 bg-amber-500/8 px-3 py-2.5 dark:bg-amber-500/10',
    heading: 'text-amber-800 dark:text-amber-300',
    Icon: AlertTriangle,
  },
  plan: {
    wrapper: 'rounded-xl border border-stone-200/90 bg-stone-100/70 px-3 py-2.5 dark:border-slate-700/80 dark:bg-slate-800/45',
    heading: 'text-emerald-800 dark:text-emerald-300',
    Icon: Target,
  },
  default: {
    wrapper: 'space-y-1.5',
    heading: 'text-stone-800 dark:text-slate-200',
    Icon: Compass,
  },
};

function renderInline(
  text: string,
  legalMoves?: Set<string>,
  onPlayMove?: (san: string) => void
): React.ReactNode {
  const segments = parseInlineSegments(text);

  return segments.map((seg, idx) => {
    if (seg.type === 'text') {
      return <React.Fragment key={idx}>{seg.text}</React.Fragment>;
    }

    if (seg.type === 'eval') {
      const positive = seg.text.startsWith('+');
      const negative = seg.text.startsWith('-');
      return (
        <span
          key={idx}
          className={cn(
            'mx-0.5 inline-block rounded px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums',
            positive
              ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300'
              : negative
                ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                : 'bg-stone-200/80 text-stone-700 dark:bg-slate-800 dark:text-slate-300'
          )}
        >
          {seg.text}
        </span>
      );
    }

    const playableSan = extractPlayableSan(seg.text);
    const canPlay = Boolean(playableSan && legalMoves?.has(playableSan) && onPlayMove);

    if (seg.type === 'code') {
      if (canPlay && playableSan && onPlayMove) {
        return (
          <button
            key={idx}
            type="button"
            onClick={() => onPlayMove(playableSan)}
            title={`Play ${playableSan} on board`}
            className="mx-0.5 inline-block rounded border border-emerald-500/35 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[12px] font-semibold text-emerald-800 transition-colors hover:bg-emerald-500/20 dark:text-emerald-300"
          >
            {seg.text}
          </button>
        );
      }
      return (
        <code
          key={idx}
          className="mx-0.5 inline-block rounded bg-stone-200/75 px-1.5 py-0.5 font-mono text-[12px] text-stone-900 dark:bg-slate-800 dark:text-amber-200"
        >
          {seg.text}
        </code>
      );
    }

    if (canPlay && playableSan && onPlayMove) {
      return (
        <button
          key={idx}
          type="button"
          onClick={() => onPlayMove(playableSan)}
          title={`Play ${playableSan} on board`}
          className="mx-0.5 inline-block rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 font-semibold text-emerald-900 underline decoration-emerald-500/40 underline-offset-2 transition-colors hover:bg-emerald-500/20 dark:text-emerald-200"
        >
          {seg.text}
        </button>
      );
    }

    return (
      <strong key={idx} className="font-semibold text-stone-950 dark:text-white">
        {seg.text}
      </strong>
    );
  });
}

/**
 * Renders structured Grandmaster Coach responses (sections, bullets, move chips, eval badges)
 * cleanly during live token streaming and after completion.
 */
export const CoachMessageContent: React.FC<CoachMessageContentProps> = ({
  text,
  streaming = false,
  legalMoves,
  onPlayMove,
}) => {
  const sections = parseCoachSections(text);

  if (sections.length === 0 && streaming) {
    return (
      <div className="flex items-center gap-2 py-1 text-xs text-stone-500 dark:text-slate-400">
        <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
        Streaming analysis from Stockfish 19 &amp; Gemini...
      </div>
    );
  }

  return (
    <div className="space-y-2.5 text-[13.5px] leading-relaxed">
      {sections.map((section, sIdx) => {
        const style = SECTION_STYLES[section.kind];
        const Icon = style.Icon;
        return (
          <div key={sIdx} className={style.wrapper}>
            {section.title && (
              <div
                className={cn(
                  'mb-1 flex items-center gap-1.5 font-display text-xs font-bold uppercase tracking-wider',
                  style.heading
                )}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{section.title}</span>
              </div>
            )}
            <div className="space-y-1.5">
              {section.blocks.map((block, bIdx) => {
                if (block.type === 'bullets') {
                  return (
                    <ul key={bIdx} className="space-y-1.5 pl-1">
                      {block.items.map((item, iIdx) => (
                        <li key={iIdx} className="flex items-start gap-2">
                          <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-600 dark:bg-emerald-400" />
                          <span>{renderInline(item, legalMoves, onPlayMove)}</span>
                        </li>
                      ))}
                    </ul>
                  );
                }
                return (
                  <p key={bIdx} className="text-stone-800 dark:text-slate-200">
                    {renderInline(block.text, legalMoves, onPlayMove)}
                  </p>
                );
              })}
            </div>
          </div>
        );
      })}
      {streaming && (
        <span
          aria-label="Streaming response"
          className="inline-block h-3.5 w-1.5 animate-pulse rounded-sm bg-emerald-500 align-middle"
        />
      )}
    </div>
  );
};
