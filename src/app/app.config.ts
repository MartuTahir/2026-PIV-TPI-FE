import {
  ApplicationConfig,
  ErrorHandler,
  inject,
  provideAppInitializer,
  provideZonelessChangeDetection,
} from '@angular/core';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';

import { firstValueFrom } from 'rxjs';

import { routes } from './app.routes';
import { loggingInterceptor } from './core/interceptors/logging.interceptor';
import { authInterceptor } from './core/interceptors/auth.interceptor';
import { caseConverterInterceptor } from './core/interceptors/case-converter.interceptor';
import { GlobalErrorHandler } from './core/error-handling/global-error-handler';
import { AuthService } from './core/services/auth.service';

/**
 * Main application configuration.
 */
export const appConfig: ApplicationConfig = {
  providers: [
    provideZonelessChangeDetection(),
    provideRouter(routes, withComponentInputBinding()),
    provideHttpClient(
      withFetch(),
      withInterceptors([loggingInterceptor, authInterceptor, caseConverterInterceptor]),
    ),
    provideAnimationsAsync(),
    { provide: ErrorHandler, useClass: GlobalErrorHandler },
    provideAppInitializer(() => firstValueFrom(inject(AuthService).restoreSession())),
  ],
};
