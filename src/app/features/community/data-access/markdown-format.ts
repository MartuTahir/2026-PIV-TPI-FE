/** Markdown formatting commands offered by the post editor toolbar. */
export type MarkdownCommand = 'bold' | 'italic' | 'code' | 'link' | 'list' | 'heading' | 'quote';

/** Text and selection after a command was applied. */
export interface MarkdownEdit {
  value: string;
  selectionStart: number;
  selectionEnd: number;
}

const INLINE_MARKERS: Partial<Record<MarkdownCommand, string>> = {
  bold: '**',
  italic: '*',
};

const LINE_PREFIXES: Partial<Record<MarkdownCommand, string>> = {
  list: '- ',
  heading: '## ',
  quote: '> ',
};

const LINK_PLACEHOLDER = 'https://';
const LINK_LABEL = 'text';

/**
 * Applies a Markdown command to a text selection and returns the new text and selection.
 * Inline commands and line prefixes toggle: applying one twice restores the original text.
 * Positions are UTF-16 code units, the same unit as `HTMLTextAreaElement` selections.
 */
export function applyMarkdown(
  value: string,
  selectionStart: number,
  selectionEnd: number,
  command: MarkdownCommand,
): MarkdownEdit {
  const start = Math.max(0, Math.min(selectionStart, selectionEnd));
  const end = Math.min(value.length, Math.max(selectionStart, selectionEnd));
  if (command === 'link') return applyLink(value, start, end);
  if (command === 'code') return applyCodeBlock(value, start, end);
  const marker = INLINE_MARKERS[command];
  if (marker) return applyInline(value, start, end, marker);
  return applyLinePrefix(value, start, end, LINE_PREFIXES[command] ?? '');
}

/** A single `*` is italic only when it is not one of a pair of bold markers. */
function isLoneMarker(text: string, index: number, marker: string): boolean {
  return marker !== '*' || text[index] !== '*';
}

function applyInline(value: string, start: number, end: number, marker: string): MarkdownEdit {
  const size = marker.length;
  const selected = value.slice(start, end);

  if (
    selected.length >= size * 2 &&
    selected.startsWith(marker) &&
    selected.endsWith(marker) &&
    isLoneMarker(selected, size, marker) &&
    isLoneMarker(selected, selected.length - size - 1, marker)
  ) {
    const inner = selected.slice(size, selected.length - size);
    return {
      value: value.slice(0, start) + inner + value.slice(end),
      selectionStart: start,
      selectionEnd: start + inner.length,
    };
  }

  if (
    value.slice(0, start).endsWith(marker) &&
    value.slice(end).startsWith(marker) &&
    isLoneMarker(value, start - size - 1, marker) &&
    isLoneMarker(value, end + size, marker)
  ) {
    return {
      value: value.slice(0, start - size) + selected + value.slice(end + size),
      selectionStart: start - size,
      selectionEnd: end - size,
    };
  }

  return {
    value: value.slice(0, start) + marker + selected + marker + value.slice(end),
    selectionStart: start + size,
    selectionEnd: end + size,
  };
}

function applyLink(value: string, start: number, end: number): MarkdownEdit {
  const label = value.slice(start, end);
  if (label) {
    const urlStart = start + label.length + 3;
    return {
      value: `${value.slice(0, start)}[${label}](${LINK_PLACEHOLDER})${value.slice(end)}`,
      selectionStart: urlStart,
      selectionEnd: urlStart + LINK_PLACEHOLDER.length,
    };
  }
  return {
    value: `${value.slice(0, start)}[${LINK_LABEL}](${LINK_PLACEHOLDER})${value.slice(end)}`,
    selectionStart: start + 1,
    selectionEnd: start + 1 + LINK_LABEL.length,
  };
}

function applyLinePrefix(value: string, start: number, end: number, prefix: string): MarkdownEdit {
  const lineStart = value.lastIndexOf('\n', start - 1) + 1;
  // A selection that ends right after a newline does not reach into the next line.
  const reach = end > start && value[end - 1] === '\n' ? end - 1 : end;
  const newline = value.indexOf('\n', reach);
  const lineEnd = newline === -1 ? value.length : newline;
  const lines = value.slice(lineStart, lineEnd).split('\n');

  const targets = lines.length > 1 ? lines.filter(line => line !== '') : lines;
  const remove = targets.every(line => line.startsWith(prefix));
  const next = lines
    .map(line => {
      if (remove) return line.startsWith(prefix) ? line.slice(prefix.length) : line;
      if (lines.length > 1 && line === '') return line;
      return line.startsWith(prefix) ? line : prefix + line;
    })
    .join('\n');

  const edited = value.slice(0, lineStart) + next + value.slice(lineEnd);
  if (start === end) {
    const delta = next.length - (lineEnd - lineStart);
    return {
      value: edited,
      selectionStart: Math.max(lineStart, start + delta),
      selectionEnd: Math.max(lineStart, start + delta),
    };
  }
  return { value: edited, selectionStart: lineStart, selectionEnd: lineStart + next.length };
}

const FENCE = '```';
const OPENING_FENCE_LINE = /```[^\n]*\n$/;

/**
 * The code command writes a fenced block, the one the post view shows as a box with its language
 * and copy button. A single backtick would only render inline code. Applying it to a block (the
 * selection includes the fences, or they surround it) removes the fences, language included.
 */
function applyCodeBlock(value: string, start: number, end: number): MarkdownEdit {
  const selected = value.slice(start, end);

  const wrapped = /^```[^\n]*\n([\s\S]*)\n```$/.exec(selected);
  if (wrapped) {
    return {
      value: value.slice(0, start) + wrapped[1] + value.slice(end),
      selectionStart: start,
      selectionEnd: start + wrapped[1].length,
    };
  }

  const before = value.slice(0, start);
  const after = value.slice(end);
  const opening = OPENING_FENCE_LINE.exec(before);
  if (opening && after.startsWith(`\n${FENCE}`)) {
    return {
      value:
        before.slice(0, before.length - opening[0].length) +
        selected +
        after.slice(1 + FENCE.length),
      selectionStart: start - opening[0].length,
      selectionEnd: end - opening[0].length,
    };
  }

  // Each fence sits on its own line: break the line only where the selection is not already at one.
  const lead = before === '' || before.endsWith('\n') ? '' : '\n';
  const tail = after === '' || after.startsWith('\n') ? '' : '\n';
  const open = `${lead}${FENCE}\n`;
  return {
    value: `${before}${open}${selected}\n${FENCE}${tail}${after}`,
    selectionStart: start + open.length,
    selectionEnd: end + open.length,
  };
}
