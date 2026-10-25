import { HttpContext, HttpContextToken } from '@angular/common/http';
import { Injectable, computed, inject } from '@angular/core';

import { HttpGenericService } from '../../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../../core/interceptors/auth.interceptor';
import { TokenStoreService } from '../../../../core/services/token-store.service';

import {
  JAVA_LANGUAGE,
  LanguageDescriptor,
  LanguageDefinition,
  languageDefinition,
} from './language-registry';

const CATALOG_SESSION = new HttpContextToken<string | null>(() => null);

function normalizeFrontendKinds(raw: unknown): readonly string[] {
  if (
    !Array.isArray(raw) ||
    !raw.every((item: unknown): item is string => typeof item === 'string')
  ) {
    return ['none'];
  }
  const unique = Array.from(new Set(raw));
  if (!unique.includes('none')) {
    return ['none', ...unique];
  }
  return unique;
}

export function parseCatalog(value: unknown): readonly LanguageDescriptor[] {
  if (!Array.isArray(value)) throw new Error('Invalid language catalog');
  const entries: unknown[] = value;
  const valid = entries.every(entry => {
    if (typeof entry !== 'object' || entry === null) return false;
    const record = entry as Record<string, unknown>;
    return (
      typeof record['code'] === 'string' &&
      typeof record['name'] === 'string' &&
      typeof record['defaultFile'] === 'string' &&
      ['extensions', 'applicableDimensions', 'availableStyleChecks', 'defaultStyleChecks'].every(
        key => {
          const items = record[key];
          return Array.isArray(items) && items.every((item: unknown) => typeof item === 'string');
        },
      )
    );
  });
  if (!valid) throw new Error('Invalid language catalog entry');
  return entries.map(entry => {
    const record = entry as Record<string, unknown>;
    return {
      ...(record as unknown as LanguageDescriptor),
      availableFrontendKinds: normalizeFrontendKinds(
        record['availableFrontendKinds'] ?? record['available_frontend_kinds'],
      ),
    };
  });
}

/** A root resource shares one request across the authenticated app session. Failure stays Java-only. */
@Injectable({ providedIn: 'root' })
export class LanguageCatalogService {
  private readonly http = inject(HttpGenericService);
  private readonly session = inject(TokenStoreService);
  private readonly catalog = this.http.resource<readonly LanguageDescriptor[]>(
    () =>
      this.session.userId()
        ? {
            url: '/practical-challenge/languages',
            context: new HttpContext()
              .set(SKIP_ERROR_TOAST, true)
              .set(CATALOG_SESSION, this.session.userId()),
            // Reading the identity invalidates the session cache when another account signs in.
          }
        : undefined,
    { parse: parseCatalog },
  );
  readonly languages = computed<readonly LanguageDescriptor[]>(() => {
    const entries = this.catalog.hasValue() ? this.catalog.value() : undefined;
    if (!entries) return [JAVA_LANGUAGE];
    return [
      entries.find(entry => entry.code === 'JAVA') ?? JAVA_LANGUAGE,
      ...entries.filter(entry => entry.code !== 'JAVA'),
    ];
  });
  descriptor(code: string): LanguageDescriptor | undefined {
    return this.languages().find(language => language.code === code);
  }
  definition(code: string): LanguageDefinition {
    return languageDefinition(code, this.descriptor(code));
  }
}
