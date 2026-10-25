import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  ViewEncapsulation,
} from '@angular/core';
import { DomSanitizer, type SafeHtml } from '@angular/platform-browser';

const BLOCKED_TAGS = [
  'script',
  'iframe',
  'object',
  'embed',
  'base',
  'meta',
  'link',
  'style',
  'form',
];

const DANGEROUS_PROTOCOLS = ['javascript:', 'vbscript:', 'data:'];

const EXACT_ALLOWED_STYLE_PROPERTIES = new Set([
  'color',
  'background-color',
  'font-size',
  'font-weight',
  'font-style',
  'font-family',
  'text-align',
  'text-decoration',
  'line-height',
  'letter-spacing',
  'width',
  'max-width',
]);

const FORBIDDEN_STYLE_VALUE_PATTERNS = [
  /url\s*\(/i,
  /image-set\s*\(/i,
  /\bimage\s*\(/i,
  /\bsrc\s*\(/i,
  /cross-fade\s*\(/i,
  /element\s*\(/i,
  /paint\s*\(/i,
  /attr\s*\(/i,
  /expression\s*\(/i,
  /@import/i,
  /javascript\s*:/i,
  /behavior/i,
  /-moz-binding/i,
];

function isAllowedStyleProperty(property: string): boolean {
  if (property.startsWith('border-image')) {
    return false;
  }
  if (EXACT_ALLOWED_STYLE_PROPERTIES.has(property)) {
    return true;
  }
  return (
    property === 'margin' ||
    property.startsWith('margin-') ||
    property === 'padding' ||
    property.startsWith('padding-') ||
    property === 'border' ||
    property.startsWith('border-')
  );
}

function isSafeStyleValue(value: string): boolean {
  if (!value || value.includes('\\')) {
    return false;
  }
  return !FORBIDDEN_STYLE_VALUE_PATTERNS.some(pattern => pattern.test(value));
}

/**
 * Filters inline styles to allow only whitelisted CSS properties and safe values.
 * Removes forbidden patterns (url, expression, @import, javascript, behavior, -moz-binding, backslash)
 * and unwhitelisted properties. Returns an empty string if no valid declarations remain.
 */
export function sanitizeInlineStyle(styleValue: string): string {
  if (!styleValue?.trim()) {
    return '';
  }
  const declarations = styleValue.split(';');
  const safeDeclarations: string[] = [];

  for (const decl of declarations) {
    const trimmed = decl.trim();
    if (!trimmed) continue;
    const colonIndex = trimmed.indexOf(':');
    if (colonIndex === -1) continue;

    const property = trimmed.slice(0, colonIndex).trim().toLowerCase();
    const value = trimmed.slice(colonIndex + 1).trim();

    if (!property || !value) continue;

    if (isAllowedStyleProperty(property) && isSafeStyleValue(value)) {
      safeDeclarations.push(`${property}: ${value}`);
    }
  }

  return safeDeclarations.join('; ');
}

/**
 * Removes the parts of authored HTML that can run code or break page integrity
 * (script, style, form, embed-like tags, `on*` event handlers, `srcdoc`, and
 * dangerous protocol URLs like `javascript:`, `vbscript:`, `data:` including obfuscated variants)
 * while keeping safe markup that the course editor can produce
 * (buttons, tables, code samples, styled blocks, media, ...).
 */
export function cleanRichHtml(html: string): string {
  if (!html || typeof DOMParser === 'undefined') return html ?? '';
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll(BLOCKED_TAGS.join(',')).forEach(node => node.remove());
  doc.body.querySelectorAll('*').forEach(element => {
    // Enforce rel="noopener noreferrer" on target="_blank" links to prevent tabnabbing
    if (element.tagName.toLowerCase() === 'a' && element.getAttribute('target') === '_blank') {
      element.setAttribute('rel', 'noopener noreferrer');
    }
    for (const attr of Array.from(element.attributes)) {
      const name = attr.name.toLowerCase();
      // Normalize value by stripping whitespace and control characters (e.g. &#x09; / tabs)
      // eslint-disable-next-line no-control-regex
      const normalizedValue = attr.value.replace(/[\s\u0000-\u001F]/g, '').toLowerCase();

      // Block inline event handlers (onclick, onload, onerror, etc.)
      if (name.startsWith('on')) {
        element.removeAttribute(attr.name);
        continue;
      }

      // Block srcdoc attributes which allow arbitrary HTML/script execution
      if (name === 'srcdoc') {
        element.removeAttribute(attr.name);
        continue;
      }

      // Filter inline styles to keep only whitelisted properties and safe values
      if (name === 'style') {
        const sanitized = sanitizeInlineStyle(attr.value);
        if (sanitized) {
          element.setAttribute('style', sanitized);
        } else {
          element.removeAttribute(attr.name);
        }
        continue;
      }

      // Check URL attributes for dangerous protocols (javascript:, vbscript:, data:)
      const isUrlAttr =
        name === 'href' ||
        name === 'src' ||
        name === 'action' ||
        name === 'formaction' ||
        name === 'xlink:href';

      const isSafeImageDataUrl =
        element.tagName.toLowerCase() === 'img' &&
        name === 'src' &&
        normalizedValue.startsWith('data:image/');

      if (
        isUrlAttr &&
        !isSafeImageDataUrl &&
        DANGEROUS_PROTOCOLS.some(proto => normalizedValue.startsWith(proto))
      ) {
        element.removeAttribute(attr.name);
      }
    }
  });
  return doc.body.innerHTML;
}

/**
 * Renders HTML authored in the course rich-text editor (section and subsection descriptions)
 * as real markup, styled with the design tokens. Not encapsulated on purpose: the injected
 * nodes do not carry Angular's scoping attributes.
 */
@Component({
  selector: 'app-rich-content',
  standalone: true,
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="app-rich-content" [innerHTML]="safeHtml()"></div>
  `,
  styles: `
    app-rich-content {
      display: block;
      min-width: 0;
    }

    .app-rich-content {
      color: inherit;
      line-height: 1.6;
      overflow-wrap: anywhere;
    }

    .app-rich-content > :last-child {
      margin-bottom: 0;
    }

    .app-rich-content :where(p, ul, ol, pre, blockquote, table, hr, figure) {
      margin: 0 0 0.75rem;
    }

    .app-rich-content :where(h1, h2, h3, h4, h5, h6) {
      margin: 0 0 0.5rem;
      color: var(--tpi-text);
      line-height: 1.25;
    }

    .app-rich-content :where(ul, ol) {
      padding-inline-start: 1.5rem;
    }

    .app-rich-content :where(a) {
      color: var(--tpi-primary);
      text-decoration: underline;
      text-underline-offset: 0.15em;
    }

    .app-rich-content :where(button, input[type='button'], input[type='submit']) {
      padding: 0.45rem 0.9rem;
      color: var(--tpi-bg);
      background: var(--tpi-primary);
      border: 1px solid var(--tpi-primary);
      border-radius: 0.375rem;
      font: inherit;
      font-weight: 600;
      cursor: pointer;
    }

    .app-rich-content :where(button, input[type='button'], input[type='submit']):focus-visible {
      outline: 2px solid var(--tpi-text);
      outline-offset: 2px;
    }

    .app-rich-content :where(button:disabled) {
      cursor: not-allowed;
      opacity: 0.6;
    }

    .app-rich-content :where(pre) {
      max-width: 100%;
      overflow-x: auto;
      padding: 0.75rem;
      color: var(--tpi-text);
      background: var(--tpi-bg);
      border: 1px solid var(--tpi-border);
      border-radius: 0.375rem;
    }

    .app-rich-content :where(code) {
      padding: 0.1rem 0.3rem;
      color: var(--tpi-text);
      background: var(--tpi-bg);
      border-radius: 0.25rem;
    }

    .app-rich-content :where(pre code) {
      padding: 0;
      background: transparent;
    }

    .app-rich-content :where(blockquote) {
      padding-inline-start: 1rem;
      color: var(--tpi-text-secondary);
      border-inline-start: 3px solid var(--tpi-primary);
    }

    .app-rich-content :where(img, video) {
      max-width: 100%;
      height: auto;
    }

    .app-rich-content :where(table) {
      width: 100%;
      border-collapse: collapse;
    }

    .app-rich-content :where(th, td) {
      padding: 0.5rem;
      text-align: start;
      border: 1px solid var(--tpi-border);
    }

    .app-rich-content :where(th) {
      color: var(--tpi-text);
      background: var(--tpi-bg);
    }

    .app-rich-content :where(hr) {
      border: 0;
      border-top: 1px solid var(--tpi-border);
    }
  `,
})
export class RichContentComponent {
  private readonly sanitizer = inject(DomSanitizer);

  /** Authored HTML to render. */
  readonly html = input<string>('');

  readonly safeHtml = computed<SafeHtml>(() =>
    this.sanitizer.bypassSecurityTrustHtml(cleanRichHtml(this.html())),
  );
}
