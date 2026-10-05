import {
  ApplicationConfig,
  ErrorHandler,
  inject,
  isDevMode,
  provideAppInitializer,
  provideZonelessChangeDetection,
} from '@angular/core';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';

import { provideTransloco } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';

import { ThemeService } from '@2026-p4-fe/ui';

import { routes } from './app.routes';
import { loggingInterceptor } from './core/interceptors/logging.interceptor';
import { authInterceptor } from './core/interceptors/auth.interceptor';
import { caseConverterInterceptor } from './core/interceptors/case-converter.interceptor';
import { GlobalErrorHandler } from './core/error-handling/global-error-handler';
import { AuthService } from './core/auth/auth.service';
import { TranslocoHttpLoader } from './core/i18n/transloco-http.loader';
import { SkinService } from './core/services/skin.service';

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
    provideTransloco({
      config: {
        availableLangs: ['es', 'en'],
        defaultLang: 'es',
        fallbackLang: 'es',
        reRenderOnLangChange: true,
        prodMode: !isDevMode(),
      },
      loader: TranslocoHttpLoader,
    }),
    { provide: ErrorHandler, useClass: GlobalErrorHandler },
    provideAppInitializer(() => firstValueFrom(inject(AuthService).restoreSession())),
    // Forces the ui-kit's ThemeService to instantiate (and apply its default
    // theme to <html>) on every route. Without this it's only created as a
    // side effect of <generic-navbar>, which never renders on public routes
    // (login, register, ...) — they'd be stuck without a data-theme attribute.
    provideAppInitializer(() => {
      inject(ThemeService);
    }),
    // Same reasoning, for the project's own sobrio/gamer skin toggle (see
    // SkinService) — it isn't tied to any component, so nothing else would
    // ever instantiate it on a public route.
    provideAppInitializer(() => {
      inject(SkinService);
    }),
  ],
};
