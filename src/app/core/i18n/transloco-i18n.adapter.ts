import { Injectable, Signal, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';

import { TranslocoService } from '@jsverse/transloco';
import { filter, firstValueFrom } from 'rxjs';

import { I18nParams, LangCode, SUPPORTED_LANGS } from './i18n.models';
import { I18nPort } from './i18n.port';

/** `I18nPort` implementation backed by Transloco. The only file that talks to it. */
@Injectable()
export class TranslocoI18nAdapter extends I18nPort {
  private readonly transloco = inject(TranslocoService);

  /** Bumped whenever a dictionary finishes loading, so `translate()` re-evaluates. */
  private readonly dictionaryVersion = signal(0);

  readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  }) as Signal<LangCode>;

  readonly availableLangs: readonly LangCode[] = SUPPORTED_LANGS;

  constructor() {
    super();
    this.transloco.events$
      .pipe(
        filter(event => event.type === 'translationLoadSuccess'),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.dictionaryVersion.update(version => version + 1));
  }

  /** Number of the latest `setLang()` call, so the last call wins whatever the load order. */
  private latestRequest = 0;

  async setLang(lang: LangCode): Promise<void> {
    const request = ++this.latestRequest;
    await firstValueFrom(this.transloco.load(lang));
    // A later call (the person's pick, SYS-01 arriving) may have finished loading first:
    // activating this one now would bring an outdated language back.
    if (request === this.latestRequest) this.transloco.setActiveLang(lang);
  }

  t(key: string, params?: I18nParams): string {
    // Read the signals so a `computed` or `effect` that translates runs again when the language
    // changes or a dictionary finishes loading. Outside a reactive context they are ignored.
    this.lang();
    this.dictionaryVersion();
    return this.transloco.translate(key, params);
  }

  translate(key: string, params?: I18nParams): Signal<string> {
    return computed(() => this.t(key, params));
  }

  /**
   * Looks the key up in the loaded dictionaries instead of translating it: a translation of a
   * missing key goes through Transloco's missing handler, which warns on the console, and
   * `resolveErrorMessage` asks for `errors.byCode.<code>` on every error. The fallback language
   * counts too, as `t()` falls back to it (`useFallbackTranslation`).
   */
  has(key: string): boolean {
    const fallback = this.transloco.config.fallbackLang ?? [];
    const langs = [
      this.transloco.getActiveLang(),
      ...(Array.isArray(fallback) ? fallback : [fallback]),
    ];
    return langs.some(lang => {
      const value: unknown = this.transloco.getTranslation(lang)[key];
      return typeof value === 'string' && value !== '';
    });
  }
}
