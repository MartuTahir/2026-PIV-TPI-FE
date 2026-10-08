import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { Translation, TranslocoLoader } from '@jsverse/transloco';
import { Observable } from 'rxjs';

import { SKIP_CASE_CONVERSION } from '../interceptors/case-converter.interceptor';

/**
 * Loads translation dictionaries from `assets/i18n/{lang}.json`.
 *
 * Case conversion is skipped on purpose: the global interceptor would rewrite
 * the dictionary keys (snake_case -> camelCase) and break key lookups.
 */
@Injectable({ providedIn: 'root' })
export class TranslocoHttpLoader implements TranslocoLoader {
  private readonly http = inject(HttpClient);

  getTranslation(lang: string): Observable<Translation> {
    return this.http.get<Translation>(`assets/i18n/${lang}.json`, {
      context: new HttpContext().set(SKIP_CASE_CONVERSION, true),
    });
  }
}
