import { Injectable, Signal, computed, inject, isDevMode, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { TranslocoService } from '@jsverse/transloco';
import { filter, firstValueFrom } from 'rxjs';

import { LoggerService } from '../logger/logger.service';
import { DEFAULT_LANG, I18nParams, LangCode, SUPPORTED_LANGS } from './i18n.models';
import { I18nPort } from './i18n.port';
import { I18N_NAMESPACE_SCOPE, I18nScope } from './i18n-scopes.generated';
import { TranslocoDictionaryLoader } from './transloco-dictionary.loader';

/** How long a scope that failed to load waits before a missing key may ask for it again. */
const SCOPE_RETRY_MS = 3000;

/** `I18nPort` implementation backed by Transloco. The only file that talks to it. */
@Injectable()
export class TranslocoI18nAdapter extends I18nPort {
  private readonly transloco = inject(TranslocoService);
  private readonly loader = inject(TranslocoDictionaryLoader);
  private readonly logger = inject(LoggerService);

  /** Scopes asked for so far: a language that becomes active loads them before it shows. */
  private readonly requestedScopes = new Set<I18nScope>();
  /** `scope/lang` -> its load, shared by everyone who asks; a failed one is forgotten to be retried. */
  private readonly scopeLoads = new Map<string, Promise<void>>();
  /** Language `setLang()` is loading, which is not the active one yet. */
  private loadingLang: LangCode | null = null;

  /** Bumped whenever a dictionary finishes loading or fallback changes, so `translate()` re-evaluates. */
  private readonly dictionaryVersion = signal(0);

  readonly lang: Signal<LangCode> = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  }) as Signal<LangCode>;

  private readonly currentDefaultLang = signal<LangCode>(DEFAULT_LANG);
  readonly defaultLang = this.currentDefaultLang.asReadonly();

  readonly availableLangs: readonly LangCode[] = SUPPORTED_LANGS;

  constructor() {
    super();
    // A dictionary may finish loading after `langChanges$` already emitted (for example when
    // `setLang()` pre-loads another language while a translation is on screen). Keep reactive
    // translations up to date with any loaded dictionary.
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
    this.loadingLang = lang;
    try {
      // The scopes on screen change language with the core: without them the new language would
      // show raw keys wherever a scope is read.
      const core = firstValueFrom(this.transloco.load(lang));
      // Without scopes on screen nothing else is awaited, so the language activates as before.
      await (this.requestedScopes.size ? Promise.all([core, this.loadScopesIn(lang)]) : core);
    } finally {
      if (request === this.latestRequest) this.loadingLang = null;
    }
    // A later call (the person's pick, SYS-01 arriving) may have finished loading first:
    // activating this one now would bring an outdated language back.
    if (request === this.latestRequest) this.transloco.setActiveLang(lang);
  }

  override async loadScopes(scopes: readonly I18nScope[]): Promise<void> {
    for (const scope of scopes) this.requestedScopes.add(scope);
    const active = this.transloco.getActiveLang() as LangCode;
    // A language on its way in needs them too: it becomes active as soon as it finishes loading.
    const langs = new Set([active, this.loadingLang ?? active]);
    await Promise.all([...langs].flatMap(lang => scopes.map(scope => this.loadScope(scope, lang))));
  }

  /** Loads every requested scope in `lang`; one that fails is left for its keys to ask again. */
  private async loadScopesIn(lang: LangCode): Promise<void> {
    await Promise.all(
      [...this.requestedScopes].map(scope => this.loadScope(scope, lang).catch(() => undefined)),
    );
  }

  private loadScope(scope: I18nScope, lang: LangCode): Promise<void> {
    const id = `${scope}/${lang}`;
    let load = this.scopeLoads.get(id);
    if (!load) {
      load = this.loader.getScope(scope, lang).then(dictionary => {
        // Merged into the dictionary of the language: a group may be spread over the core and a scope.
        this.transloco.setTranslation(dictionary, lang, { merge: true, emitChange: false });
        this.dictionaryVersion.update(version => version + 1);
      });
      this.scopeLoads.set(id, load);
      // Bumping the version makes the raw keys on screen read again, which asks for the scope
      // anew: with zoneless change detection nothing else would re-render them.
      load.catch(() =>
        setTimeout(() => {
          this.scopeLoads.delete(id);
          this.dictionaryVersion.update(version => version + 1);
        }, SCOPE_RETRY_MS),
      );
    }
    return load;
  }

  /**
   * Safety net for a key read before its scope was loaded (a route that does not declare the scope,
   * a key built at runtime): asks for the scope, and the text replaces the raw key when it arrives.
   */
  private loadScopeOf(key: string): void {
    const namespace = key.slice(0, key.indexOf('.'));
    if (!Object.hasOwn(I18N_NAMESPACE_SCOPE, namespace)) return;
    const scope = I18N_NAMESPACE_SCOPE[namespace];
    const lang = this.transloco.getActiveLang() as LangCode;
    if (this.scopeLoads.has(`${scope}/${lang}`)) return;
    if (isDevMode() && !this.requestedScopes.has(scope)) {
      this.logger.warn(
        `"${key}" was read before the "${scope}" dictionary was loaded. Declare the scope on ` +
          'the route with withI18n (npm run i18n:scopes:fix).',
      );
    }
    this.requestedScopes.add(scope);
    void this.loadScope(scope, lang).catch(() => undefined);
  }

  /** Number of the latest `setDefaultLang()` call, so the last call wins whatever the load order. */
  private latestDefaultRequest = 0;

  async setDefaultLang(lang: LangCode): Promise<void> {
    const request = ++this.latestDefaultRequest;
    const hasTranslation = Object.keys(this.transloco.getTranslation(lang)).length > 0;
    if (!hasTranslation) {
      await firstValueFrom(this.transloco.load(lang));
    }
    if (request !== this.latestDefaultRequest) return;
    this.currentDefaultLang.set(lang);
    this.transloco.setDefaultLang(lang);
    this.transloco.setFallbackLangForMissingTranslation({ fallbackLang: lang });
    this.dictionaryVersion.update(version => version + 1);
  }

  t(key: string, params?: I18nParams): string {
    // Read the signals so a `computed` or `effect` that translates runs again when the language
    // changes or a dictionary finishes loading or fallback changes. Outside a reactive context they are ignored.
    this.lang();
    this.dictionaryVersion();
    const result = this.transloco.translate(key, params);
    // If the active language and the configured default language (SYS-01) do not have the translation,
    // Transloco returns the raw key. Fall back to Spanish (DEFAULT_LANG) as ultimate recourse.
    if (
      result === key &&
      this.transloco.getActiveLang() !== DEFAULT_LANG &&
      this.defaultLang() !== DEFAULT_LANG
    ) {
      const spanishResult = this.transloco.translate(key, params, DEFAULT_LANG);
      if (spanishResult !== key) {
        return spanishResult;
      }
    }
    if (result === key) this.loadScopeOf(key);
    return result;
  }

  translate(key: string, params?: I18nParams): Signal<string> {
    return computed(() => this.t(key, params));
  }

  /**
   * Looks the key up in the loaded dictionaries instead of translating it: a translation of a
   * missing key goes through Transloco's missing handler, which warns on the console, and
   * `resolveErrorMessage` asks for `errors.byCode.<code>` on every error. The fallback language
   * counts too, as `t()` falls back to it (`useFallbackTranslation`). Spanish (DEFAULT_LANG) is also
   * checked as ultimate recourse.
   */
  has(key: string): boolean {
    const fallback = this.defaultLang();
    const langs = [this.transloco.getActiveLang(), fallback, DEFAULT_LANG];
    const found = langs.some(lang => {
      const value: unknown = this.transloco.getTranslation(lang)?.[key];
      return typeof value === 'string' && value !== '';
    });
    if (!found) this.loadScopeOf(key);
    return found;
  }
}
