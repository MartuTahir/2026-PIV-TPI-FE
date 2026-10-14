import {
  ApplicationConfig,
  ErrorHandler,
  inject,
  provideAppInitializer,
  provideZonelessChangeDetection,
} from '@angular/core';
import {
  NavigationCancel,
  NavigationEnd,
  NavigationError,
  NavigationStart,
  Router,
  provideRouter,
  withComponentInputBinding,
} from '@angular/router';
import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';

import { firstValueFrom } from 'rxjs';

import { AppearanceService, ThemeService } from '@2026-p4-fe/ui';
import { AccentService } from './core/accent/accent.service';

import { routes } from './app.routes';
import { loggingInterceptor } from './core/interceptors/logging.interceptor';
import { authInterceptor } from './core/interceptors/auth.interceptor';
import { caseConverterInterceptor } from './core/interceptors/case-converter.interceptor';
import { GlobalErrorHandler } from './core/error-handling/global-error-handler';
import { AuthService } from './core/auth/auth.service';
import { provideI18n } from './core/i18n';
import { LoggerService } from './core/logger/logger.service';

import { adminErrorInterceptor } from './features/admin';

/**
 * Main application configuration.
 */
export const appConfig: ApplicationConfig = {
  providers: [
    provideZonelessChangeDetection(),
    provideRouter(routes, withComponentInputBinding()),
    provideHttpClient(
      withFetch(),
      withInterceptors([
        adminErrorInterceptor,
        loggingInterceptor,
        authInterceptor,
        caseConverterInterceptor,
      ]),
    ),
    provideAnimationsAsync(),
    provideI18n(),
    { provide: ErrorHandler, useClass: GlobalErrorHandler },
    provideAppInitializer(() => {
      const auth = inject(AuthService);
      const logger = inject(LoggerService);
      const router = inject(Router);
      const startedAt = performance.now();

      logger.error('bootstrap.restore-session.start', { url: location.pathname });
      router.events.subscribe(event => {
        if (event instanceof NavigationStart) {
          logger.error('router.navigation.start', { id: event.id, url: event.url });
        } else if (event instanceof NavigationEnd) {
          logger.error('router.navigation.end', {
            id: event.id,
            url: event.url,
            urlAfterRedirects: event.urlAfterRedirects,
          });
        } else if (event instanceof NavigationCancel) {
          logger.error('router.navigation.cancel', {
            id: event.id,
            url: event.url,
            reason: event.reason,
          });
        } else if (event instanceof NavigationError) {
          logger.error('router.navigation.error', { id: event.id, url: event.url });
        }
      });

      return firstValueFrom(auth.restoreSession()).finally(() => {
        logger.error('bootstrap.restore-session.end', {
          durationMilliseconds: Math.round(performance.now() - startedAt),
        });
      });
    }),
    // Forces the ui-kit's ThemeService and AppearanceService to instantiate (and
    // apply their default theme/appearance to <html>) on every route. Without this
    // they're only created as a side effect of <generic-navbar>, which never renders
    // on public routes (login, register, ...) — they'd be stuck without data-theme
    // and data-appearance attributes.
    provideAppInitializer(() => {
      inject(ThemeService);
      inject(AppearanceService);
      inject(AccentService);
    }),
  ],
};
