import { inject, Injectable } from '@angular/core';

import { GenericToastTone, ToastService as UiToastService } from '@2026-p4-fe/ui';

import { I18nPort } from '../i18n';

export type ToastKind = 'info' | 'success' | 'warning' | 'error';

const KIND_TO_TONE: Record<ToastKind, GenericToastTone> = {
  info: 'info',
  success: 'success',
  warning: 'warning',
  error: 'danger',
};

/** How long a toast stays before it closes by itself, unless it is an error. */
export const TOAST_DURATION_MS = 6000;

const MAX_VISIBLE_TOASTS = 2;

function normalizeForComparison(text: string): string {
  return text
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[.!?]+$/, '')
    .toLocaleLowerCase();
}

/**
 * Joins the two halves of a toast into a single sentence. A colon between them read as a
 * technical prefix — "Bad Request: invalid_parameters" — as soon as a caller passed a
 * server string through, so the parts are punctuated as prose instead.
 * @param title The first half, an already-translated text
 * @param detail The second half, an already-translated text
 */
function asSentence(title: string, detail: string): string {
  const head = title.trimEnd().replace(/:$/, '');
  return /[.!?…]$/.test(head) ? `${head} ${detail}` : `${head}. ${detail}`;
}

/**
 * Centralized application toast service.
 * Delegates directly to the institutional UI Kit `ToastService` (@2026-p4-fe/ui)
 * while preserving the application-level API (kind, title, detail).
 *
 * `title` and `detail` are texts already resolved from the dictionaries: no caller may pass a
 * backend `detail` or `statusText` (see `docs/skills/add-backend-error-messages/SKILL.md`).
 */
@Injectable({ providedIn: 'root' })
export class ToastService {
  private readonly uiToast = inject(UiToastService);
  private readonly i18n = inject(I18nPort, { optional: true });

  readonly toasts = this.uiToast.toasts.asReadonly();

  show(kind: ToastKind, title: string, detail?: string, timeoutMs = TOAST_DURATION_MS): string {
    const normalizedTitle = title.trim();
    const normalizedDetail = detail?.trim();
    const joined = normalizedDetail
      ? normalizedTitle
        ? asSentence(normalizedTitle, normalizedDetail)
        : normalizedDetail
      : normalizedTitle || (this.i18n?.t('errors.unexpected') ?? 'Error inesperado');
    // Same sentence regardless of how the caller wrapped it (line breaks, double spaces).
    const message = joined.replace(/\s+/g, ' ').trim();
    const tone = KIND_TO_TONE[kind];

    // The same message still visible: one click, one toast, however many paths announce it.
    const comparable = normalizeForComparison(message);
    const duplicate = this.uiToast
      .toasts()
      .find(toast => toast.tone === tone && normalizeForComparison(toast.message) === comparable);
    if (duplicate) return duplicate.id;

    const visible = this.uiToast.toasts();
    const overflow = visible.length - MAX_VISIBLE_TOASTS + 1;
    if (overflow > 0) {
      // Never drop an error before a milder toast when the stack has to shrink.
      const stale = [...visible]
        .sort((a, b) => (a.tone === 'danger' ? 1 : 0) - (b.tone === 'danger' ? 1 : 0))
        .slice(0, overflow);
      for (const toast of stale) this.uiToast.dismiss(toast.id);
    }

    return this.uiToast.show(message, { tone, duration: timeoutMs });
  }

  info(title: string, detail?: string): string {
    return this.show('info', title, detail);
  }

  success(title: string, detail?: string): string {
    return this.show('success', title, detail);
  }

  warning(title: string, detail?: string): string {
    return this.show('warning', title, detail);
  }

  error(title: string, detail?: string): string {
    return this.show('error', title, detail, 8000);
  }

  dismiss(id: string | number): void {
    this.uiToast.dismiss(String(id));
  }

  clear(): void {
    this.uiToast.clear();
  }
}
