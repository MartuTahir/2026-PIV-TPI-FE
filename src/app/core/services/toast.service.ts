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

/**
 * Toasts shown at once (K-04). A run of clicks never covers the screen: the oldest message
 * goes away to make room for the new one.
 */
const MAX_VISIBLE_TOASTS = 2;

/**
 * Centralized application toast service.
 * Delegates to the institutional UI Kit `ToastService` (@2026-p4-fe/ui)
 * while preserving the application-level API (kind, title, detail).
 *
 * It also keeps one click from turning into a wall of toasts: a message that is already on
 * screen is not shown again (its id comes back), and at most {@link MAX_VISIBLE_TOASTS}
 * messages stay visible.
 */
@Injectable({ providedIn: 'root' })
export class ToastService {
  private readonly uiToast = inject(UiToastService);
  private readonly i18n = inject(I18nPort, { optional: true });

  readonly toasts = this.uiToast.toasts.asReadonly();

  show(kind: ToastKind, title: string, detail?: string, timeoutMs = 6000): string {
    const normalizedTitle = title.trim();
    const normalizedDetail = detail?.trim();
    const message = normalizedDetail
      ? normalizedTitle
        ? `${normalizedTitle}: ${normalizedDetail}`
        : normalizedDetail
      : normalizedTitle || (this.i18n?.t('errors.unexpected') ?? 'Error inesperado');
    const tone = KIND_TO_TONE[kind];

    // The same message still visible: one click, one toast, however many paths announce it.
    const duplicate = this.uiToast
      .toasts()
      .find(toast => toast.message === message && toast.tone === tone);
    if (duplicate) return duplicate.id;

    const visible = this.uiToast.toasts();
    const overflow = visible.length - MAX_VISIBLE_TOASTS + 1;
    if (overflow > 0) {
      for (const stale of visible.slice(0, overflow)) this.uiToast.dismiss(stale.id);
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
