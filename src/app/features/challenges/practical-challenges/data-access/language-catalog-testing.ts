import { Provider, signal } from '@angular/core';

import { LanguageCatalogService } from './language-catalog.service';
import { JAVA_LANGUAGE, LanguageDescriptor, languageDefinition } from './language-registry';

/** Java-only baseline; tests can expose additional enabled catalog entries explicitly. */
export function provideFakeLanguageCatalog(
  entries: readonly LanguageDescriptor[] = [JAVA_LANGUAGE],
): Provider {
  const languages = signal(entries);
  return {
    provide: LanguageCatalogService,
    useValue: {
      languages,
      descriptor: (code: string) => languages().find(entry => entry.code === code),
      definition: (code: string) =>
        languageDefinition(
          code,
          languages().find(entry => entry.code === code),
        ),
    },
  };
}
