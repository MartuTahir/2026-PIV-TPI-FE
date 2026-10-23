import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';

import { I18nPort } from '../i18n';

/**
 * Attaches the platform's active language code ('es' | 'en') in the Accept-Language
 * header exclusively for Tutor AI requests (/tutor/).
 */
export const acceptLanguageInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.includes('/tutor/')) {
    return next(req);
  }
  const lang = inject(I18nPort).lang();
  return next(req.clone({ setHeaders: { 'Accept-Language': lang } }));
};
