import { HttpContext, HttpContextToken } from '@angular/common/http';
import { Injectable, computed, inject } from '@angular/core';

import { HttpGenericService } from '../../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../../core/interceptors/auth.interceptor';
import { TokenStoreService } from '../../../../core/services/token-store.service';

import {
  JAVA_LANGUAGE,
  LanguageDescriptor,
  LanguageDefinition,
  RefactoringCapability,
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

function stringList(raw: unknown): readonly string[] | undefined {
  if (
    !Array.isArray(raw) ||
    !raw.every((item: unknown): item is string => typeof item === 'string')
  ) {
    return undefined;
  }
  return Array.from(new Set(raw));
}

function parseRefactoring(raw: unknown): RefactoringCapability | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined;
  const record = raw as Record<string, unknown>;
  if (typeof record['supported'] !== 'boolean') return undefined;
  const applicableDimensions = stringList(
    record['applicableDimensions'] ?? record['applicable_dimensions'],
  );
  const availableStyleChecks = stringList(
    record['availableStyleChecks'] ?? record['available_style_checks'],
  );
  const defaultStyleChecks = stringList(
    record['defaultStyleChecks'] ?? record['default_style_checks'],
  );
  return {
    supported: record['supported'],
    applicableDimensions: (applicableDimensions ??
      []) as RefactoringCapability['applicableDimensions'],
    availableStyleChecks: (availableStyleChecks ??
      []) as RefactoringCapability['availableStyleChecks'],
    defaultStyleChecks: (defaultStyleChecks ?? []) as RefactoringCapability['defaultStyleChecks'],
  };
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
    const challengeTypes = stringList(record['challengeTypes'] ?? record['challenge_types']);
    const refactoring = parseRefactoring(record['refactoring']);
    const descriptor: Record<string, unknown> = { ...record };
    delete descriptor['challengeTypes'];
    delete descriptor['challenge_types'];
    delete descriptor['refactoring'];
    return {
      ...(descriptor as unknown as LanguageDescriptor),
      availableFrontendKinds: normalizeFrontendKinds(
        record['availableFrontendKinds'] ?? record['available_frontend_kinds'],
      ),
      ...(challengeTypes ? { challengeTypes } : {}),
      ...(refactoring ? { refactoring } : {}),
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
