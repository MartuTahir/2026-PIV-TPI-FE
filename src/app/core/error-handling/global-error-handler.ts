import { ErrorHandler, Injectable, inject } from '@angular/core';

import { I18nPort } from '../i18n';
import { LoggerService } from '../logger/logger.service';
import { ApiError } from '../models/problem-details.model';
import { ToastService } from '../services/toast.service';

/**
 * Minimum time between two fallback toasts. A rendering error can repeat on every
 * change detection pass; without this the screen would fill with duplicate toasts.
 */
const TOAST_COOLDOWN_MS = 2000;

/**
 * Global application error handler.
 *
 * HTTP failures already surface through `authInterceptor` (inline or toast), so
 * this handler only reports errors nothing else claimed: it always logs and, at
 * most once per cooldown, shows a generic message to the user.
 */
@Injectable()
export class GlobalErrorHandler implements ErrorHandler {
  private readonly logger = inject(LoggerService);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nPort);

  private lastToastAt = 0;

  /**
   * Handle an unhandled application error.
   * @param error The unhandled error
   */
  handleError(error: unknown): void {
    this.logger.error('Unhandled application error', error);

    if (error instanceof ApiError) {
      return;
    }

    const now = Date.now();
    if (now - this.lastToastAt < TOAST_COOLDOWN_MS) {
      return;
    }

    this.lastToastAt = now;
    this.toast.error(this.i18n.t('errors.unexpected'));
  }
}
