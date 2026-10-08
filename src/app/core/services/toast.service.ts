import { inject, Injectable } from '@angular/core';

import { GenericToastTone, ToastService as UiToastService } from '@2026-p4-fe/ui';

export type ToastKind = 'info' | 'success' | 'warning' | 'error';

const KIND_TO_TONE: Record<ToastKind, GenericToastTone> = {
  info: 'info',
  success: 'success',
  warning: 'warning',
  error: 'danger',
};

/**
 * Centralized application toast service.
 * Delegates directly to the institutional UI Kit `ToastService` (@2026-p4-fe/ui)
 * while preserving the application-level API (kind, title, detail).
 */
@Injectable({ providedIn: 'root' })
export class ToastService {
  private readonly uiToast = inject(UiToastService);

  readonly toasts = this.uiToast.toasts.asReadonly();

  show(kind: ToastKind, title: string, detail?: string, timeoutMs = 6000): string {
    const message = detail ? (title ? `${title}: ${detail}` : detail) : title;
    return this.uiToast.show(message, {
      tone: KIND_TO_TONE[kind],
      duration: timeoutMs,
    });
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
