import { computed, signal } from '@angular/core';
import { Marked } from 'marked';

import { cleanRichHtml } from '../../../../core/ui/html-sanitize/html-sanitize';
import { parseYouTubeUrl } from '../../../courses/data-access/youtube-url';

/** The four kinds of resource the wizard can add. */
export type ResourceKind = 'file' | 'link' | 'video' | 'text';

/** Text resources are written as Markdown or as HTML. */
export type TextFormat = 'markdown' | 'html';

/** The three steps of the stepper, numbered as the boceto shows them. */
export type WizardStep = 1 | 2 | 3;

export const RESOURCE_KINDS: readonly ResourceKind[] = ['file', 'link', 'video', 'text'];

/**
 * Everything typed for one resource. Each kind keeps its own state, so switching kind never
 * erases what was written for another one.
 */
export interface ResourceDraft {
  readonly kind: ResourceKind | null;
  readonly title: string;
  readonly description: string;
  readonly file: File | null;
  readonly linkUrl: string;
  readonly videoUrl: string;
  readonly textFormat: TextFormat;
  readonly markdown: string;
  readonly html: string;
}

export function emptyResourceDraft(): ResourceDraft {
  return {
    kind: null,
    title: '',
    description: '',
    file: null,
    linkUrl: '',
    videoUrl: '',
    textFormat: 'markdown',
    markdown: '',
    html: '',
  };
}

/** A field that stops the content step. `missing` = empty, `invalid` = written but wrong. */
export interface ContentIssue {
  readonly field: 'kind' | 'title' | 'file' | 'link' | 'video' | 'text';
  readonly reason: 'missing' | 'invalid';
}

const NOCOOKIE_EMBED_HOST = 'www.youtube-nocookie.com';
const NOCOOKIE_EMBED_PATH = /^\/embed\/[A-Za-z0-9_-]{11}$/;

/** Only http and https addresses are valid links for a resource. */
export function isValidLinkUrl(raw: string): boolean {
  const value = raw.trim();
  if (!value) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Player address of a YouTube video: `youtube-nocookie.com/embed/<id>`, with the start time when
 * the link has one. Accepts watch?v=, youtu.be/, shorts/ and embed/ links. Null for anything else.
 */
export function youTubeEmbedUrl(raw: string): string | null {
  const parsed = parseYouTubeUrl(raw);
  if (parsed.kind !== 'video') return null;
  const start = parsed.startSeconds ? `?start=${parsed.startSeconds}` : '';
  return `https://${NOCOOKIE_EMBED_HOST}/embed/${parsed.videoId}${start}`;
}

/**
 * True only for a youtube-nocookie embed address. The component marks a URL as trusted for the
 * iframe only when this holds, so nothing else can reach `bypassSecurityTrustResourceUrl`.
 */
export function isYouTubeNoCookieEmbed(url: string | null): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === 'https:' &&
      parsed.hostname === NOCOOKIE_EMBED_HOST &&
      NOCOOKIE_EMBED_PATH.test(parsed.pathname)
    );
  } catch {
    return false;
  }
}

/** The issues that stop the content step, in the order the form shows them. */
export function contentIssues(draft: ResourceDraft): readonly ContentIssue[] {
  const issues: ContentIssue[] = [];
  if (!draft.kind) issues.push({ field: 'kind', reason: 'missing' });
  if (!draft.title.trim()) issues.push({ field: 'title', reason: 'missing' });
  switch (draft.kind) {
    case 'file':
      if (!draft.file) issues.push({ field: 'file', reason: 'missing' });
      break;
    case 'link':
      if (!draft.linkUrl.trim()) issues.push({ field: 'link', reason: 'missing' });
      else if (!isValidLinkUrl(draft.linkUrl)) issues.push({ field: 'link', reason: 'invalid' });
      break;
    case 'video':
      if (!draft.videoUrl.trim()) issues.push({ field: 'video', reason: 'missing' });
      else if (!youTubeEmbedUrl(draft.videoUrl)) {
        issues.push({ field: 'video', reason: 'invalid' });
      }
      break;
    case 'text':
      if (!textSourceOf(draft, draft.textFormat).trim()) {
        issues.push({ field: 'text', reason: 'missing' });
      }
      break;
    default:
      break;
  }
  return issues;
}

export function isContentValid(draft: ResourceDraft): boolean {
  return contentIssues(draft).length === 0;
}

export function textSourceOf(draft: ResourceDraft, format: TextFormat): string {
  return format === 'markdown' ? draft.markdown : draft.html;
}

/** Markdown to HTML, as the editor of the course does it. Output is sanitized before any preview. */
export function markdownToHtml(markdown: string): string {
  return new Marked().parse(markdown, { async: false });
}

/** What a student would see for a text resource: sanitized, never raw author markup. */
export function textPreviewHtml(source: string, format: TextFormat): string {
  if (!source.trim()) return '';
  const html = format === 'markdown' ? markdownToHtml(source) : source;
  return cleanRichHtml(html);
}

/** Format of an imported text file, from its extension; null when it is not .md or .html. */
export function importFormatOf(fileName: string): TextFormat | null {
  if (/\.(md|markdown)$/i.test(fileName)) return 'markdown';
  if (/\.html?$/i.test(fileName)) return 'html';
  return null;
}

/** Size in the boceto's style: «860 KB» or «1,5 MB» (decimal comma). */
export function formatFileSize(bytes: number): string {
  if (bytes >= 1048576) return `${(bytes / 1048576).toFixed(1).replace('.', ',')} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}

/** A replacement of the text the teacher already wrote, waiting for confirmation. */
export interface PendingReplace {
  readonly label: 'import' | 'convert';
  readonly apply: () => void;
}

/**
 * Signal state of the wizard. It holds one resource; the steps only move forward when the step
 * is valid, and going back is always allowed.
 */
export class ResourceWizardState {
  readonly draft = signal<ResourceDraft>(emptyResourceDraft());
  readonly step = signal<WizardStep>(1);
  readonly reached = signal<WizardStep>(1);
  /** Errors of the content step are shown only after the first attempt to leave it. */
  readonly contentErrorsShown = signal(false);
  readonly pendingReplace = signal<PendingReplace | null>(null);

  readonly issues = computed(() => contentIssues(this.draft()));
  readonly contentValid = computed(() => this.issues().length === 0);
  readonly embedUrl = computed(() => youTubeEmbedUrl(this.draft().videoUrl));
  readonly leftoverKinds = computed<readonly ResourceKind[]>(() => {
    const draft = this.draft();
    return RESOURCE_KINDS.filter(kind => kind !== draft.kind && hasWrittenFor(draft, kind));
  });

  /** Changes the kind; what was written for the other kinds stays in the draft. */
  pickKind(kind: ResourceKind): void {
    this.patch({ kind });
  }

  patch(changes: Partial<ResourceDraft>): void {
    this.draft.update(draft => ({ ...draft, ...changes }));
  }

  /** Moves to a step. Leaving the content step with errors keeps the user there and shows them. */
  goTo(target: WizardStep): boolean {
    if (target > this.step() && this.step() === 1 && !this.contentValid()) {
      this.contentErrorsShown.set(true);
      return false;
    }
    if (target > this.step() && target > this.reached()) {
      this.reached.set(target);
    }
    this.step.set(target);
    return true;
  }

  next(): boolean {
    const step = this.step();
    if (step >= 3) return false;
    return this.goTo((step + 1) as WizardStep);
  }

  back(): void {
    const step = this.step();
    if (step > 1) this.step.set((step - 1) as WizardStep);
  }

  /**
   * Puts an imported or converted text in place. When the same format already has text, the change
   * waits as a pending replacement, so nothing the teacher wrote disappears without confirmation.
   */
  replaceText(
    format: TextFormat,
    text: string,
    label: PendingReplace['label'],
  ): 'applied' | 'confirm' {
    const current = textSourceOf(this.draft(), format);
    const apply = (): void => {
      this.pendingReplace.set(null);
      this.patch(
        format === 'markdown'
          ? { markdown: text, textFormat: 'markdown' }
          : { html: text, textFormat: 'html' },
      );
    };
    if (current.trim() && current !== text) {
      this.pendingReplace.set({ label, apply });
      return 'confirm';
    }
    apply();
    return 'applied';
  }

  /** Converts the Markdown into the HTML buffer, asking first when the HTML already has text. */
  convertToHtml(): 'applied' | 'confirm' {
    return this.replaceText('html', markdownToHtml(this.draft().markdown), 'convert');
  }

  cancelReplace(): void {
    this.pendingReplace.set(null);
  }
}

function hasWrittenFor(draft: ResourceDraft, kind: ResourceKind): boolean {
  switch (kind) {
    case 'file':
      return !!draft.file;
    case 'link':
      return !!draft.linkUrl.trim();
    case 'video':
      return !!draft.videoUrl.trim();
    case 'text':
      return !!(draft.markdown.trim() || draft.html.trim());
  }
}
