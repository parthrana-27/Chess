export type CoachSectionKind = 'verdict' | 'ideas' | 'candidates' | 'mistake' | 'plan' | 'default';

export type CoachBlock =
  | { type: 'paragraph'; text: string }
  | { type: 'bullets'; items: string[] };

export interface CoachSection {
  title: string | null;
  kind: CoachSectionKind;
  blocks: CoachBlock[];
}

export type InlineSegment =
  | { type: 'text'; text: string }
  | { type: 'bold'; text: string }
  | { type: 'code'; text: string }
  | { type: 'eval'; text: string };

const SECTION_CLASSIFIERS: Array<{ pattern: RegExp; kind: CoachSectionKind }> = [
  { pattern: /\b(verdict|summary)\b/i, kind: 'verdict' },
  { pattern: /\b(key ideas?|position breakdown|what happens)\b/i, kind: 'ideas' },
  { pattern: /\b(candidate|compar|recapture|lines?)\b/i, kind: 'candidates' },
  { pattern: /\b(mistake|watch out|trap|avoid)\b/i, kind: 'mistake' },
  { pattern: /\b(next plan|takeaway|plan)\b/i, kind: 'plan' },
];

function classifySection(title: string): CoachSectionKind {
  for (const entry of SECTION_CLASSIFIERS) {
    if (entry.pattern.test(title)) {
      return entry.kind;
    }
  }
  return 'default';
}

/**
 * Parses streaming or complete Grandmaster Coach markdown into structured sections and blocks.
 */
export function parseCoachSections(rawText: string): CoachSection[] {
  const lines = rawText.replace(/\r\n/g, '\n').split('\n');
  const sections: CoachSection[] = [];
  let current: CoachSection = { title: null, kind: 'default', blocks: [] };
  let pendingBullets: string[] = [];

  const flushBullets = () => {
    if (pendingBullets.length > 0) {
      current.blocks.push({ type: 'bullets', items: pendingBullets });
      pendingBullets = [];
    }
  };

  const pushCurrentIfNonEmpty = () => {
    flushBullets();
    if (current.title !== null || current.blocks.length > 0) {
      sections.push(current);
    }
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      flushBullets();
      continue;
    }

    const headingMatch = trimmed.match(/^#{1,4}\s+(.+)$/);
    if (headingMatch) {
      pushCurrentIfNonEmpty();
      const title = headingMatch[1].replace(/\*\*/g, '').trim();
      current = {
        title,
        kind: classifySection(title),
        blocks: [],
      };
      continue;
    }

    const bulletMatch = trimmed.match(/^(?:[-*•]|\d+\))\s+(.+)$/);
    if (bulletMatch) {
      pendingBullets.push(bulletMatch[1].trim());
      continue;
    }

    flushBullets();
    const takeawayMatch = trimmed.match(/^\*\*Takeaway:\*\*\s*(.+)$/i);
    if (takeawayMatch && current.kind !== 'plan') {
      pushCurrentIfNonEmpty();
      current = {
        title: 'Next Plan',
        kind: 'plan',
        blocks: [{ type: 'paragraph', text: takeawayMatch[1].trim() }],
      };
      continue;
    }

    current.blocks.push({ type: 'paragraph', text: trimmed });
  }

  pushCurrentIfNonEmpty();
  return sections;
}

/**
 * Splits a line into styled inline segments (bold, inline code/PV, eval pills, plain text).
 */
export function parseInlineSegments(text: string): InlineSegment[] {
  const segments: InlineSegment[] = [];
  const tokenRegex = /(`[^`]+`|\*\*[^*]+\*\*|\((?:[+-]\d+\.\d{2}|0\.00|[+-]?M\d+)\))/g;
  let lastIndex = 0;

  for (const match of text.matchAll(tokenRegex)) {
    const idx = match.index ?? 0;
    if (idx > lastIndex) {
      segments.push({ type: 'text', text: text.slice(lastIndex, idx) });
    }
    const token = match[0];
    if (token.startsWith('`') && token.endsWith('`')) {
      segments.push({ type: 'code', text: token.slice(1, -1) });
    } else if (token.startsWith('**') && token.endsWith('**')) {
      segments.push({ type: 'bold', text: token.slice(2, -2) });
    } else {
      segments.push({ type: 'eval', text: token.slice(1, -1) });
    }
    lastIndex = idx + token.length;
  }

  if (lastIndex < text.length) {
    segments.push({ type: 'text', text: text.slice(lastIndex) });
  }
  return segments;
}

/**
 * Extracts a single SAN move candidate from formatted move text like "4. Nxd4" or "4...Nc6".
 */
export function extractPlayableSan(token: string): string | null {
  const cleaned = token.trim().replace(/^\d+\.(?:\.\.)?\s*/, '');
  if (!cleaned || /\s/.test(cleaned)) return null;
  if (/^(?:O-O-O|O-O|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?[+#]?)$/.test(cleaned)) {
    return cleaned;
  }
  return null;
}
