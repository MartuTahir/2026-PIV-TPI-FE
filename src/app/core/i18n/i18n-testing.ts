import { Provider, Signal, computed, signal } from '@angular/core';

import { I18nParams, LangCode, SUPPORTED_LANGS } from './i18n.models';
import { I18nPort } from './i18n.port';

/** In-memory `I18nPort` for specs: returns dictionary values or the key. */
export class FakeI18nPort extends I18nPort {
  private readonly current = signal<LangCode>('es');

  readonly lang = this.current.asReadonly();
  readonly availableLangs: readonly LangCode[] = SUPPORTED_LANGS;

  private readonly dictionary: Record<string, string>;

  constructor(dictionary: Record<string, string> = {}) {
    super();
    this.dictionary = dictionary;
  }

  setLang(lang: LangCode): Promise<void> {
    this.current.set(lang);
    return Promise.resolve();
  }

  t(key: string, params?: I18nParams): string {
    const template = this.dictionary[key] ?? key;
    return Object.entries(params ?? {}).reduce(
      (text, [name, value]) => text.replace(`{{ ${name} }}`, String(value)),
      template,
    );
  }

  translate(key: string, params?: I18nParams): Signal<string> {
    return computed(() => {
      this.lang();
      return this.t(key, params);
    });
  }

  has(key: string): boolean {
    return key in this.dictionary;
  }
}

/** Provides `FakeI18nPort` (optionally with a flat key -> text dictionary) to a TestBed. */
export function provideFakeI18n(dictionary: Record<string, string> = {}): Provider {
  return { provide: I18nPort, useValue: new FakeI18nPort(dictionary) };
}
