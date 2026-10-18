// marked and dompurify are not declared in package.json: they are the copies monaco-editor already
// installs (marked@14.0.0, dompurify@3.4.8), so the feature adds no dependency. If monaco stops
// shipping them, the build fails here and they have to be declared.
import { Marked, Token, Tokens } from 'marked';
import DOMPurify, { Config } from 'dompurify';

/**
 * Level a Markdown `#` takes in the page. Never 1: the page title keeps the only `h1`, and the
 * caller picks the level that follows its own headings so none is skipped.
 */
export type MarkdownHeadingLevel = 2 | 3 | 4 | 5 | 6;

/** Rendered Markdown that is not a code block: sanitized HTML for `[innerHTML]`. */
export interface MarkdownHtmlSegment {
  readonly kind: 'html';
  readonly html: string;
}

/** A top-level code block, shown with the UI kit's code block instead of HTML. */
export interface MarkdownCodeSegment {
  readonly kind: 'code';
  /** The code as written. marked turns each leading tab into four spaces; nothing else changes. */
  readonly code: string;
  /** First word after the opening fence (`java` in a Java block); empty when there is none. */
  readonly language: string;
}

/** A post body in reading order: HTML parts and code blocks. */
export type MarkdownSegment = MarkdownHtmlSegment | MarkdownCodeSegment;

export interface MarkdownRenderOptions {
  /** Level of a Markdown `#`. Deeper headings follow it and stop at `h6`. Defaults to 2. */
  readonly topHeadingLevel?: MarkdownHeadingLevel;
}

const DEFAULT_TOP_HEADING_LEVEL: MarkdownHeadingLevel = 2;
const DEEPEST_HEADING_LEVEL = 6;

/**
 * Own instance, so a `marked.use()` elsewhere in the app (the code editor ships marked too) never
 * changes how a post renders.
 */
const markdown = new Marked({
  async: false,
  gfm: true,
  // A line break typed in the textarea stays a line break, as in GitHub comments.
  breaks: true,
  tokenizer: {
    // Raw HTML is never read as HTML: it stays text and the reader sees what the author typed.
    // Escaping it later in the renderer is not enough: after an inline <kbd>, <code>, <pre> or
    // <script> marked leaves the following text unescaped, and a tag without its closing `>` gets
    // through.
    html: (): undefined => undefined,
    tag: (): undefined => undefined,
    // A GFM table stays the text the author typed: the front shows tables only with GenericTable,
    // never as a native <table>.
    table: (): undefined => undefined,
  },
  renderer: {
    // A task list item keeps its box as text instead of a native checkbox.
    checkbox: ({ checked }): string => (checked ? '[x]' : '[ ]'),
    // An image becomes a link to it: loading it would tell its server who reads the post and when.
    // marked already escapes the description; the URL is used only when there is none.
    image({ href, title, text }): string {
      const label = text || escapeHtml(href);
      return this.link({
        type: 'link',
        raw: label,
        href,
        title,
        text: label,
        tokens: [{ type: 'text', raw: label, text: label }],
      });
    },
  },
});

/**
 * Second layer: only the tags and attributes marked itself writes. Anything else (scripts, event
 * handlers, iframes, styles) is removed. URLs follow DOMPurify's default list (http(s), mailto,
 * tel, relative paths and a few more): a link to `javascript:` or `data:` loses its `href`. marked
 * does not filter link URLs, so this layer is the one that neutralizes `[x](javascript:...)`.
 */
const SANITIZE_CONFIG: Config = {
  ALLOWED_TAGS: [
    'p',
    'br',
    'hr',
    'h2',
    'h3',
    'h4',
    'h5',
    'h6',
    'strong',
    'em',
    'del',
    'code',
    'pre',
    'blockquote',
    'ul',
    'ol',
    'li',
    'a',
  ],
  ALLOWED_ATTR: ['href', 'title', 'start'],
  ALLOW_DATA_ATTR: false,
  ALLOW_ARIA_ATTR: false,
};

/** Own instance, so hooks or settings another library adds to the shared one never apply here. */
const purifier = DOMPurify();

const isCode = (token: Token): token is Tokens.Code => token.type === 'code';
const isHeading = (token: Token): token is Tokens.Heading => token.type === 'heading';

/**
 * Turns a Markdown post into segments ready to show: sanitized HTML, and code blocks apart so the
 * view renders them with the UI kit. This is the only Markdown renderer of the feature (question
 * preview, thread and answers).
 *
 * Only top-level code blocks become code segments. A code block inside a list item or a quote
 * stays in the HTML as `<pre><code>`, since a component cannot be placed inside HTML text.
 *
 * Bind the HTML with `[innerHTML]` as it comes. Angular sanitizes it again, which is the third
 * layer; never mark it as trusted with `bypassSecurityTrustHtml`.
 * @param source the Markdown the backend stores, possibly empty
 * @param options how the headings fit the page
 * @returns the segments in reading order; none when there is nothing to show
 */
export function renderMarkdown(
  source: string | null | undefined,
  options: MarkdownRenderOptions = {},
): MarkdownSegment[] {
  if (!source?.trim()) return [];

  const tokens = markdown.lexer(source);
  shiftHeadings(tokens, options.topHeadingLevel ?? DEFAULT_TOP_HEADING_LEVEL);

  const segments: MarkdownSegment[] = [];
  let pending: Token[] = [];
  const flushPending = (): void => {
    const html = toSafeHtml(pending);
    if (html) segments.push({ kind: 'html', html });
    pending = [];
  };

  for (const token of tokens) {
    if (isCode(token)) {
      flushPending();
      segments.push({ kind: 'code', code: token.text, language: firstWord(token.lang) });
    } else {
      pending.push(token);
    }
  }
  flushPending();
  return segments;
}

function shiftHeadings(tokens: Token[], topLevel: MarkdownHeadingLevel): void {
  // walkTokens returns what the callback returns; this one returns nothing, so nothing is awaited.
  void markdown.walkTokens(tokens, token => {
    if (isHeading(token)) {
      token.depth = Math.min(token.depth + topLevel - 1, DEEPEST_HEADING_LEVEL);
    }
  });
}

function toSafeHtml(tokens: Token[]): string {
  if (tokens.length === 0) return '';
  return purifier.sanitize(markdown.parser(tokens), SANITIZE_CONFIG).trim();
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function firstWord(info: string | undefined): string {
  return info?.trim().split(/\s+/)[0] ?? '';
}
