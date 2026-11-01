import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';

import { I18nPort } from '../i18n';

/**
 * Attaches the platform's active language code ('es' | 'en' | 'pt') in the Accept-Language
 * header for Tutor AI (/tutor/) and notifications (/notifications) requests.
 */
export const acceptLanguageInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.includes('/tutor/') && !req.url.includes('/notifications')) {
    return next(req);
  }
  const lang = inject(I18nPort).lang();
  return next(req.clone({ setHeaders: { 'Accept-Language': lang } }));
};
