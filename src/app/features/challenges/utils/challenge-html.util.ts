// DOMPurify is a direct dependency: the sanitizer must not depend on what Monaco happens to ship.
import DOMPurify, { type Config } from 'dompurify';

/** Same limit as the engine's ChallengeTextLimits.DESCRIPTION_MAX_LENGTH (tpi-engine-challenge#377).
 * An engine deployed before that change refuses more than 500 and the page shows that refusal. */
export const DESCRIPTION_HTML_MAX_LENGTH = 20000;

const purifier = DOMPurify();

/** Properties an author may style inline. Nothing that positions, loads a resource or overlays the UI. */
const ALLOWED_CSS_PROPERTIES = new Set([
  'color',
  'background',
  'background-color',
  'background-image',
  'font',
  'font-family',
  'font-size',
  'font-weight',
  'font-style',
  'line-height',
  'letter-spacing',
  'text-align',
  'text-decoration',
  'text-transform',
  'text-shadow',
  'text-indent',
  'white-space',
  'word-break',
  'overflow-wrap',
  'vertical-align',
  'margin',
  'margin-top',
  'margin-right',
  'margin-bottom',
  'margin-left',
  'padding',
  'padding-top',
  'padding-right',
  'padding-bottom',
  'padding-left',
  'border',
  'border-top',
  'border-right',
  'border-bottom',
  'border-left',
  'border-color',
  'border-width',
  'border-style',
  'border-radius',
  'border-collapse',
  'border-spacing',
  'box-shadow',
  'display',
  'flex',
  'flex-direction',
  'flex-wrap',
  'flex-grow',
  'flex-shrink',
  'flex-basis',
  'justify-content',
  'align-items',
  'align-content',
  'align-self',
  'gap',
  'row-gap',
  'column-gap',
  'grid-template-columns',
  'grid-template-rows',
  'grid-column',
  'grid-row',
  'width',
  'min-width',
  'max-width',
  'height',
  'min-height',
  'max-height',
  'opacity',
  'list-style',
  'list-style-type',
  'table-layout',
]);
const ALLOWED_DISPLAY =
  /^(?:block|inline|inline-block|flex|inline-flex|grid|table|table-row|table-cell|list-item)$/i;
const FORBIDDEN_CSS_VALUE = /expression|javascript:|@import|behavio(?:u)?r|binding|\/\*|[\\<>]/i;
const ALLOWED_CSS_FUNCTIONS = new Set([
  'rgb',
  'rgba',
  'hsl',
  'hsla',
  'hwb',
  'lab',
  'lch',
  'oklab',
  'oklch',
  'color',
  'color-mix',
  'linear-gradient',
  'radial-gradient',
  'conic-gradient',
  'repeating-linear-gradient',
  'repeating-radial-gradient',
  'repeating-conic-gradient',
  'calc',
  'min',
  'max',
  'clamp',
]);

function hasUnsafeCssFunction(value: string): boolean {
  return Array.from(value.matchAll(/([a-z_][\w-]*)\s*\(/gi)).some(
    match => !ALLOWED_CSS_FUNCTIONS.has(match[1].toLowerCase()),
  );
}

/** Keeps only the safe declarations of an inline style attribute. */
export function sanitizeStyle(style: string): string {
  const kept: string[] = [];
  for (const declaration of style.split(';')) {
    const colon = declaration.indexOf(':');
    if (colon < 1) continue;
    const property = declaration.slice(0, colon).trim().toLowerCase();
    const value = declaration
      .slice(colon + 1)
      .trim()
      .replace(/\s*!important\s*$/i, '');
    if (!ALLOWED_CSS_PROPERTIES.has(property) || !value || value.length > 200) continue;
    if (FORBIDDEN_CSS_VALUE.test(value) || hasUnsafeCssFunction(value)) continue;
    if (property === 'display' && !ALLOWED_DISPLAY.test(value)) continue;
    kept.push(`${property}:${value}`);
  }
  return kept.join(';');
}

purifier.addHook('afterSanitizeAttributes', node => {
  if (!node.hasAttribute?.('style')) return;
  const style = sanitizeStyle(node.getAttribute('style') ?? '');
  if (style) node.setAttribute('style', style);
  else node.removeAttribute('style');
});

const config: Config = {
  ALLOWED_TAGS: [
    'p',
    'br',
    'hr',
    'strong',
    'b',
    'em',
    'i',
    'u',
    's',
    'small',
    'sub',
    'sup',
    'mark',
    'abbr',
    'kbd',
    'cite',
    'q',
    'code',
    'pre',
    'a',
    'ul',
    'ol',
    'li',
    'dl',
    'dt',
    'dd',
    'blockquote',
    'h1',
    'h2',
    'h3',
    'h4',
    'h5',
    'h6',
    'div',
    'span',
    'section',
    'article',
    'header',
    'footer',
    'main',
    'aside',
    'nav',
    'figure',
    'figcaption',
    'details',
    'summary',
    'table',
    'caption',
    'thead',
    'tbody',
    'tfoot',
    'tr',
    'th',
    'td',
  ],
  ALLOWED_ATTR: ['href', 'style', 'colspan', 'rowspan', 'title', 'lang'],
  ALLOW_DATA_ATTR: false,
  ALLOW_ARIA_ATTR: false,
  FORBID_TAGS: [
    'script',
    'style',
    'iframe',
    'img',
    'svg',
    'math',
    'object',
    'embed',
    'form',
    'input',
    'textarea',
    'button',
    'link',
    'meta',
    'base',
  ],
};

/**
 * A whole page pasted as source (<!DOCTYPE>, <html>, <body style="...">) becomes its body content;
 * the body's own style moves to a wrapper <div> so the page keeps its background and fonts.
 */
function unwrapDocument(html: string): string {
  if (!/<(?:!doctype|html|head|body)\b/i.test(html)) return html;
  const body = new DOMParser().parseFromString(html, 'text/html').body;
  const style = body.getAttribute('style');
  if (!style) return body.innerHTML;
  const wrapper = body.ownerDocument.createElement('div');
  wrapper.setAttribute('style', style);
  wrapper.innerHTML = body.innerHTML;
  return wrapper.outerHTML;
}

/** True when the whole text is HTML source (for example a page copied from a code editor). */
export function looksLikeHtmlSource(text: string): boolean {
  const source = text.trim();
  return /^<(?:!doctype|[a-z][\w-]*)[\s\S]*>$/i.test(source) && /<\/[a-z][\w-]*\s*>/i.test(source);
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function safeChallengeUrl(value: string): string {
  const url = value.trim();
  if (!/^https:\/\/|^mailto:/i.test(url)) return '';
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'mailto:' ? url : '';
  } catch {
    return '';
  }
}

/** Sanitize untrusted description markup and enforce the link policy after parsing. */
export function sanitizeDescriptionHtml(html: string): string {
  if (!html.trim()) return '';
  const safe = purifier.sanitize(unwrapDocument(html), config);
  const body = new DOMParser().parseFromString(safe, 'text/html').body;
  for (const link of Array.from(body.querySelectorAll('a'))) {
    const href = safeChallengeUrl(link.getAttribute('href') ?? '');
    if (href) {
      link.setAttribute('href', href);
      link.setAttribute('rel', 'noopener noreferrer');
      link.setAttribute('target', '_blank');
    } else {
      link.removeAttribute('href');
    }
  }
  return body.innerHTML.trim();
}

function squash(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/**
 * Typography of the preview page. System colors, not the app tokens: the page lives in a sandboxed
 * iframe, where the app stylesheet does not apply, and still follows the dark color scheme.
 */
const PREVIEW_STYLE = `:root{color-scheme:dark}*{box-sizing:border-box}
body{margin:0;padding:16px;font:14px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:CanvasText;background:Canvas;overflow-wrap:anywhere}
h1.challenge-title{margin:0 0 12px;font-size:20px}
h1,h2,h3,h4,h5,h6{line-height:1.25}
p,ul,ol,dl,blockquote,pre,table{margin:0 0 10px}
ul,ol{padding-left:22px}
a{color:LinkText}
code,pre{font-family:ui-monospace,Menlo,Consolas,monospace;background:color-mix(in srgb,CanvasText 10%,transparent);border-radius:4px}
code{padding:1px 4px}
pre{padding:10px;overflow:auto}
blockquote{margin-left:0;padding-left:12px;border-left:3px solid GrayText;color:GrayText}
table{border-collapse:collapse}
th,td{border:1px solid GrayText;padding:6px 8px}
hr{border:0;border-top:1px solid GrayText}
:is(div,section,article,aside,header,footer,figure)[style*="border-radius"]:not([style*="inline"]){overflow:hidden}`;

/**
 * The challenge as the challenges screens show it: a full page with the title and the sanitized
 * description, meant for a sandboxed iframe (no scripts, no forms, no same-origin access).
 */
export function buildPreviewDocument(title: string, descriptionHtml: string): string {
  const heading = squash(title)
    ? `<h1 class="challenge-title">${escapeHtml(squash(title))}</h1>`
    : '';
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><style>${PREVIEW_STYLE}</style></head><body>${heading}${sanitizeDescriptionHtml(descriptionHtml)}</body></html>`;
}

export function isHtmlDescription(text: string): boolean {
  return /<\/?(?:p|br|hr|strong|b|em|i|u|s|small|sub|sup|mark|code|pre|a|ul|ol|li|dl|dt|dd|blockquote|h[1-6]|div|span|section|article|header|footer|main|aside|nav|figure|details|table|tr|td|th)\b[^>]*>/i.test(
    text,
  );
}

export function legacyPlainToHtml(text: string): string {
  if (!text.trim()) return '';
  return text
    .replace(/\r\n?/g, '\n')
    .split(/\n\s*\n/)
    .map(paragraph => `<p>${paragraph.split('\n').map(escapeHtml).join('<br>')}</p>`)
    .join('');
}

const PLAIN_BLOCKS = new Set([
  'P',
  'LI',
  'UL',
  'OL',
  'DL',
  'DT',
  'DD',
  'BLOCKQUOTE',
  'H1',
  'H2',
  'H3',
  'H4',
  'H5',
  'H6',
  'PRE',
  'DIV',
  'SECTION',
  'ARTICLE',
  'HEADER',
  'FOOTER',
  'MAIN',
  'ASIDE',
  'NAV',
  'FIGURE',
  'FIGCAPTION',
  'DETAILS',
  'TABLE',
  'TR',
  'HR',
]);

export function htmlToPlain(html: string): string {
  if (!html) return '';
  const body = new DOMParser().parseFromString(sanitizeDescriptionHtml(html), 'text/html').body;
  const lines: string[] = [];
  const read = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? '';
    if (!(node instanceof Element)) return '';
    if (node.tagName === 'BR') return '\n';
    const value = Array.from(node.childNodes).map(read).join('');
    if (PLAIN_BLOCKS.has(node.tagName)) return `${value}\n`;
    return value;
  };
  body.childNodes.forEach(node => lines.push(read(node)));
  return lines
    .join('')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Whether the professor's HTML is a styled page of its own: its first element sets a background.
 * Such a statement fills the card or the panel that shows it edge to edge, instead of sitting as a
 * box inside another box. A plain statement keeps the padding of its container.
 */
export function hasOwnBackground(description: string | null | undefined): boolean {
  return /^\s*<[a-z][a-z0-9]*\b[^>]*\sstyle\s*=\s*["'][^"']*background/i.test(description ?? '');
}

// Only opaque hexadecimal colors can be evaluated independently of the document and theme.
const SOLID_COLOR = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

function luminance(color: string): number {
  const hex =
    color.length === 4 ? [...color.slice(1)].map(char => char + char).join('') : color.slice(1);
  const channels = [0, 2, 4].map(index => {
    const value = parseInt(hex.slice(index, index + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function hasThemeTextContrast(color: string): boolean {
  const background = luminance(color);
  // Kit text-primary in light and dark themes. Check both for live theme changes.
  return ['#1e293b', '#f8fafc'].every(text => {
    const foreground = luminance(text);
    return (
      (Math.max(background, foreground) + 0.05) / (Math.min(background, foreground) + 0.05) >= 4.5
    );
  });
}

/**
 * The solid background color the professor's page sets on its first element, or null when there is
 * none or it is a gradient or an image. A screen that lets the statement span the whole page paints
 * this color behind it, so the page and the statement have no seam. The value goes through the
 * same style sanitizer as the statement itself.
 */
export function ownBackgroundColor(description: string | null | undefined): string | null {
  const style = /^\s*<[a-z][a-z0-9]*\b[^>]*\sstyle\s*=\s*(["'])(.*?)\1/is.exec(
    description ?? '',
  )?.[2];
  if (!style) return null;
  const safe = sanitizeStyle(style);
  for (const declaration of safe.split(';')) {
    const colon = declaration.indexOf(':');
    const property = declaration.slice(0, colon).trim();
    const value = declaration.slice(colon + 1).trim();
    if (
      (property === 'background' || property === 'background-color') &&
      SOLID_COLOR.test(value) &&
      hasThemeTextContrast(value)
    ) {
      return value;
    }
  }
  return null;
}

export function normalizeDescription(text: string): string {
  return isHtmlDescription(text) ? sanitizeDescriptionHtml(text) : legacyPlainToHtml(text);
}
