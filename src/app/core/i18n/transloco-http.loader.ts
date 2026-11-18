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
 *
 * The dictionary keeps the same URL across deploys while the bundles change
 * their names, so a browser or a proxy could pair new code with an old
 * dictionary and show raw keys (`admin.teacherPanel.summary.chartTitle`).
 * `no-cache` makes every load ask the server first: an unchanged file costs
 * a 304, a new one arrives with the code that needs it.
 *
 * The nginx of this repository already sends `Cache-Control: no-cache` for
 * `/assets/` (since 2026-10-08). This is the defense on the client side: it
 * holds whatever an edge proxy in front of it does, and it also revalidates a
 * dictionary a browser cached under an older policy, with heuristic freshness.
 * This loader is the only `HttpClient` read of a JSON under `assets/`.
 */
@Injectable({ providedIn: 'root' })
export class TranslocoHttpLoader implements TranslocoLoader {
  private readonly http = inject(HttpClient);

  getTranslation(lang: string): Observable<Translation> {
    return this.http.get<Translation>(`assets/i18n/${lang}.json`, {
      context: new HttpContext().set(SKIP_CASE_CONVERSION, true),
      cache: 'no-cache',
    });
  }
}
