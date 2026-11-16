import { Injectable, InjectionToken, inject } from '@angular/core';

import { Translation, TranslocoLoader } from '@jsverse/transloco';

import { LangCode } from './i18n.models';
import {
  DictionaryLoader,
  I18N_CORE_LOADERS,
  I18N_SCOPE_LOADERS,
  I18nScope,
} from './i18n-scopes.generated';

/** Where the dictionaries come from. */
export interface DictionarySource {
  /** The dictionary loaded before the first render, per language. */
  readonly core: Readonly<Record<LangCode, DictionaryLoader>>;
  /** The dictionary of each scope, per language. */
  readonly scopes: Readonly<Record<string, Readonly<Record<LangCode, DictionaryLoader>>>>;
}

/**
 * The dictionary files of the app. Each one is a lazy chunk of the build instead of an asset
 * fetched by URL: its name carries a content hash, so the browser keeps it without revalidating
 * and a deploy can never mix a new app with an old dictionary. A spec provides its own.
 */
export const DICTIONARY_SOURCE = new InjectionToken<DictionarySource>('DICTIONARY_SOURCE', {
  providedIn: 'root',
  factory: () => ({ core: I18N_CORE_LOADERS, scopes: I18N_SCOPE_LOADERS }),
});

/** Loads the core dictionary of a language for Transloco, and the scope dictionaries for the adapter. */
@Injectable({ providedIn: 'root' })
export class TranslocoDictionaryLoader implements TranslocoLoader {
  private readonly source = inject(DICTIONARY_SOURCE);

  getTranslation(lang: string): Promise<Translation> {
    return read(this.source.core[lang as LangCode]);
  }

  /** The dictionary of `scope` in `lang`. */
  getScope(scope: I18nScope, lang: LangCode): Promise<Translation> {
    return read(this.source.scopes[scope]?.[lang]);
  }
}

async function read(load: DictionaryLoader | undefined): Promise<Translation> {
  if (!load) throw new Error('Unknown dictionary');
  return (await load()).default as Translation;
}
