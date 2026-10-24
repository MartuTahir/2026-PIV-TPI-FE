// DOMPurify is the Monaco transitive dependency already used by community/markdown-renderer.
// The team agreed to reuse it without adding a direct package.json dependency.
import DOMPurify, { type Config } from 'dompurify';

/** Backend change pending: ChallengeCreateRequest/UpdateRequest @Size(description) 500 -> 20000.
 * Until deployed, the backend refuses longer descriptions and the page shows that refusal. */
export const DESCRIPTION_HTML_MAX_LENGTH = 20000;

const purifier = DOMPurify();
const config: Config = {
  ALLOWED_TAGS: [
    'p',
    'br',
    'strong',
    'b',
    'em',
    'i',
    'code',
    'pre',
    'a',
    'ul',
    'ol',
    'li',
    'blockquote',
    'h2',
    'h3',
  ],
  ALLOWED_ATTR: ['href'],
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
  ],
};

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
  const safe = purifier.sanitize(html, config);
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

export function splitDocument(html: string): { title: string; descriptionHtml: string } {
  const body = new DOMParser().parseFromString(html, 'text/html').body;
  const heading = body.querySelector('h1');
  const title = (heading?.textContent ?? '').replace(/\s+/g, ' ').trim();
  heading?.remove();
  const descriptionHtml = sanitizeDescriptionHtml(body.innerHTML);
  return { title, descriptionHtml: htmlToPlain(descriptionHtml) ? descriptionHtml : '' };
}

export function buildDocument(title: string, descriptionHtml: string): string {
  return `<h1>${escapeHtml(title.replace(/\s+/g, ' ').slice(0, 100))}</h1>${sanitizeDescriptionHtml(descriptionHtml) || '<p><br></p>'}`;
}

export function isHtmlDescription(text: string): boolean {
  return /<\/?(?:p|br|strong|b|em|i|code|pre|a|ul|ol|li|blockquote|h[1-6])\b[^>]*>/i.test(text);
}

export function legacyPlainToHtml(text: string): string {
  if (!text.trim()) return '';
  return text
    .replace(/\r\n?/g, '\n')
    .split(/\n\s*\n/)
    .map(paragraph => `<p>${paragraph.split('\n').map(escapeHtml).join('<br>')}</p>`)
    .join('');
}

export function htmlToPlain(html: string): string {
  if (!html) return '';
  const body = new DOMParser().parseFromString(sanitizeDescriptionHtml(html), 'text/html').body;
  const lines: string[] = [];
  const read = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? '';
    if (!(node instanceof Element)) return '';
    if (node.tagName === 'BR') return '\n';
    const value = Array.from(node.childNodes).map(read).join('');
    if (['P', 'LI', 'UL', 'OL', 'BLOCKQUOTE', 'H2', 'H3', 'PRE'].includes(node.tagName))
      return `${value}\n`;
    return value;
  };
  body.childNodes.forEach(node => lines.push(read(node)));
  return lines
    .join('')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function normalizeDescription(text: string): string {
  return isHtmlDescription(text) ? sanitizeDescriptionHtml(text) : legacyPlainToHtml(text);
}
