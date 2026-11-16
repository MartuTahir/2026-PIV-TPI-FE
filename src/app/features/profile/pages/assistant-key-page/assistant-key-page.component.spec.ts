import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { resetSessionState } from '../../../../core/auth/session-reset';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { CoursesService } from '../../../courses/data-access/courses.service';
import { AssistantKeyFacade } from '../../data-access/assistant-key.facade';
import {
  AssistantKeyCourse,
  AssistantKeyCourseView,
  AssistantKeyItem,
  AssistantKeyOverview,
} from '../../data-access/assistant-key.models';
import { AssistantKeyService } from '../../data-access/assistant-key.service';
import { AssistantKeyPageComponent } from './assistant-key-page.component';

const SECRET = 'sk-test-secret-value-1234567890';

function storedKey(overrides: Partial<AssistantKeyItem> = {}): AssistantKeyItem {
  return {
    provider: 'openai',
    maskedKey: 'sk-...7890',
    status: 'ACTIVE',
    priority: 1,
    lastFailureReason: null,
    lastFailureAt: null,
    consentVersion: 'byok-v1',
    createdAt: '2026-11-01T10:00:00Z',
    rotatedAt: null,
    lastUsedAt: '2026-11-10T10:00:00Z',
    ...overrides,
  };
}

const GEMINI = storedKey({ provider: 'gemini', maskedKey: 'AIza...4321', priority: 2 });

function overview(keys: AssistantKeyItem[] = []): AssistantKeyOverview {
  return {
    admittedProviders: [
      { provider: 'openai', label: 'OpenAI' },
      { provider: 'gemini', label: 'Google Gemini' },
    ],
    consentVersion: 'byok-v1',
    keys,
  };
}

function course(
  courseId: string,
  overrides: Partial<AssistantKeyCourse['levels'][number]> = {},
): AssistantKeyCourse {
  const level = {
    source: 'STUDENT_PRIMARY' as const,
    provider: 'openai',
    skippedKeys: [],
    unavailableReason: null,
    ...overrides,
  };
  return {
    courseId,
    practiceMode: 'STUDENT_THEN_SYSTEM',
    admittedProviders: ['openai', 'gemini'],
    levels: [
      { assistance: 'SOCRATIC_TUTOR', ...level },
      { assistance: 'ASSISTED', ...level },
      { assistance: 'AGENT', ...level },
    ],
  };
}

function view(
  offered: string[],
  courses: AssistantKeyCourse[] = [course('c1')],
): AssistantKeyCourseView {
  return { offeredProviders: offered, courses };
}

function failure(status: number, body: Record<string, unknown>): Observable<never> {
  return throwError(() => new HttpErrorResponse({ status, error: body }));
}

describe('AssistantKeyPageComponent', () => {
  let fixture: ComponentFixture<AssistantKeyPageComponent>;
  let host: HTMLElement;
  let service: {
    load: ReturnType<typeof vi.fn>;
    save: ReturnType<typeof vi.fn>;
    remove: ReturnType<typeof vi.fn>;
    test: ReturnType<typeof vi.fn>;
    reorder: ReturnType<typeof vi.fn>;
    courses: ReturnType<typeof vi.fn>;
    startCodexLogin: ReturnType<typeof vi.fn>;
    pollCodexLogin: ReturnType<typeof vi.fn>;
  };

  function render(
    initial: Observable<AssistantKeyOverview>,
    courses: Observable<AssistantKeyCourseView> = of(view(['openai', 'gemini'])),
  ): void {
    service.load.mockReturnValue(initial);
    service.courses.mockReturnValue(courses);
    fixture = TestBed.createComponent(AssistantKeyPageComponent);
    host = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  }

  function keyInput(): HTMLInputElement {
    return host.querySelector<HTMLInputElement>('generic-input input')!;
  }

  function consentInput(): HTMLInputElement {
    return host.querySelector<HTMLInputElement>('generic-checkbox input')!;
  }

  function button(label: string): HTMLButtonElement {
    const found = Array.from(host.querySelectorAll<HTMLButtonElement>('button')).find(candidate =>
      (candidate.textContent ?? '').includes(label),
    );
    if (!found) throw new Error(`No button "${label}"`);
    return found;
  }

  function type(value: string): void {
    const input = keyInput();
    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function acceptConsent(): void {
    consentInput().click();
    fixture.detectChanges();
  }

  function save(): void {
    type(SECRET);
    acceptConsent();
    button('Guardar key').click();
    fixture.detectChanges();
  }

  /** Every string the component and the facade hold, reached through fields and signals. */
  function heldStrings(target: unknown, seen = new Set<unknown>(), depth = 0): string[] {
    if (depth > 5 || target === null || seen.has(target)) return [];
    if (typeof target === 'string') return [target];
    if (typeof target === 'function') {
      // A signal is a function with a SIGNAL symbol: read its value, do not call other functions.
      const isSignal = Object.getOwnPropertySymbols(target).length > 0;
      return isSignal ? heldStrings((target as () => unknown)(), seen, depth + 1) : [];
    }
    if (typeof target !== 'object') return [];
    seen.add(target);
    // The kit input is where the typed key is allowed to live; the page only points to it.
    if (target instanceof Node || target instanceof Observable) return [];
    if (target.constructor.name === 'GenericInput') return [];
    return Object.values(target).flatMap(value => heldStrings(value, seen, depth + 1));
  }

  beforeEach((): void => {
    service = {
      load: vi.fn(),
      save: vi.fn(),
      remove: vi.fn(),
      test: vi.fn(),
      reorder: vi.fn(),
      courses: vi.fn(),
      startCodexLogin: vi.fn(),
      pollCodexLogin: vi.fn(),
    };
    TestBed.configureTestingModule({
      imports: [AssistantKeyPageComponent],
      providers: [
        provideSpanishI18n(),
        { provide: AssistantKeyService, useValue: service },
        {
          provide: CoursesService,
          useValue: {
            getMyCohorts: (): Observable<unknown[]> =>
              of([{ id: 'c1', courseBaseName: 'Programación 1' }]),
          },
        },
      ],
    });
  });

  describe('the typed key (AC-25)', () => {
    it('asks for the key in a password input that never autocompletes nor comes prefilled', () => {
      render(of(overview([storedKey()])));

      const input = keyInput();
      expect(input.type).toBe('password');
      expect(input.getAttribute('autocomplete')).toBe('off');
      expect(input.value).toBe('');
    });

    it('keeps Save disabled until the consent is accepted', () => {
      render(of(overview()));
      type(SECRET);

      expect(button('Guardar key').disabled).toBe(true);

      acceptConsent();

      expect(button('Guardar key').disabled).toBe(false);
    });

    it('reads the key from the input on submit, sends it to the service and clears the input', () => {
      service.save.mockReturnValue(of(storedKey()));
      render(of(overview()));

      save();

      expect(service.save).toHaveBeenCalledWith('openai', SECRET, 'byok-v1');
      expect(keyInput().value).toBe('');
      expect(host.textContent).toContain('sk-...7890');
    });

    it('does not hold the key in the component nor in the facade at any moment', () => {
      service.save.mockReturnValue(of(storedKey()));
      render(of(overview()));
      const facade = fixture.debugElement.injector.get(AssistantKeyFacade);

      type(SECRET);
      // Typed but not sent: the only copy is in the kit input.
      expect(heldStrings(fixture.componentInstance)).not.toContain(SECRET);
      expect(heldStrings(facade)).not.toContain(SECRET);

      acceptConsent();
      button('Guardar key').click();
      fixture.detectChanges();

      expect(heldStrings(fixture.componentInstance)).not.toContain(SECRET);
      expect(heldStrings(facade)).not.toContain(SECRET);
      expect(host.innerHTML).not.toContain(SECRET);
    });

    it('clears the typed key when the provider changes', () => {
      render(of(overview()));
      type(SECRET);

      const select = fixture.debugElement.query(el => el.name === 'generic-select');
      select.triggerEventHandler('valueChange', 'gemini');
      fixture.detectChanges();

      expect(keyInput().value).toBe('');
    });

    it('clears the typed key when the view is destroyed', () => {
      render(of(overview()));
      type(SECRET);
      const input = fixture.debugElement.query(el => el.name === 'generic-input')
        .componentInstance as { value(): string };

      fixture.destroy();

      expect(input.value()).toBe('');
    });

    it('tests the typed key and clears it', () => {
      service.test.mockReturnValue(of({ ok: true, latencyMs: 80 }));
      render(of(overview()));
      type(SECRET);

      button('Probar conexión').click();
      fixture.detectChanges();

      expect(service.test).toHaveBeenCalledWith('openai', SECRET);
      expect(keyInput().value).toBe('');
    });

    it('tests the stored key without sending any key', () => {
      service.test.mockReturnValue(of({ ok: true, latencyMs: 120 }));
      render(of(overview([storedKey()])));

      button('Probar conexión').click();
      fixture.detectChanges();

      expect(service.test).toHaveBeenCalledWith('openai', undefined);
      expect(host.textContent).toContain('Conexión correcta (120 ms)');
    });
  });

  describe('the test result when the refresh fails', () => {
    it('keeps the success visible and offers a retry that updates the keys', () => {
      service.test.mockReturnValue(of({ ok: true, latencyMs: 8 }));
      render(of(overview([storedKey()])));
      service.load.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 503 })));

      button('Probar conexión').click();
      fixture.detectChanges();

      expect(host.textContent).toContain('Conexión correcta (8 ms)');
      expect(host.textContent).toContain('No pudimos actualizar el estado de tus keys');
      expect(host.textContent).toContain('sk-...7890');
      expect(host.querySelector('section.page')).not.toBeNull();

      const updated = storedKey({ maskedKey: 'sk-...0000' });
      service.load.mockReturnValue(of(overview([updated])));
      button('Reintentar').click();
      fixture.detectChanges();

      expect(host.textContent).not.toContain('No pudimos actualizar el estado de tus keys');
      expect(host.textContent).toContain('Conexión correcta (8 ms)');
      expect(host.textContent).toContain('sk-...0000');
    });

    it('keeps the stored-key rejection visible when the refresh fails', () => {
      service.test.mockReturnValue(
        failure(424, { code: 'LLM_STUDENT_KEY', reason: 'STUDENT_KEY_INVALID' }),
      );
      render(of(overview([storedKey()])));
      service.load.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 503 })));

      button('Probar conexión').click();
      fixture.detectChanges();

      expect(service.test).toHaveBeenCalledWith('openai', undefined);
      expect(host.textContent).toContain('Tu proveedor rechazó la key. No se guardó nada.');
      expect(host.textContent).toContain('No pudimos actualizar el estado de tus keys');
      expect(host.textContent).toContain('sk-...7890');
      expect(button('Reintentar')).toBeTruthy();
    });
  });

  describe('the stored keys', () => {
    it('draws each key with the provider card of the panel and its status', () => {
      render(of(overview([storedKey(), GEMINI])));

      const cards = host.querySelectorAll('app-llm-provider-card');
      expect(cards).toHaveLength(2);
      expect(host.textContent).toContain('sk-...7890');
      expect(host.textContent).toContain('Principal');
      expect(host.textContent).toContain('Respaldo');
      expect(host.textContent).toContain('Activa');
    });

    it('shows the failing and the suspended status and the reason', () => {
      render(
        of(
          overview([
            storedKey({ status: 'FAILING', lastFailureReason: 'STUDENT_KEY_QUOTA' }),
            { ...GEMINI, status: 'SUSPENDED' },
          ]),
        ),
      );

      expect(host.textContent).toContain('Con fallas');
      expect(host.textContent).toContain('no tiene cuota o saldo');
      expect(host.textContent).toContain('Suspendida');
      expect(host.textContent).toContain('Tu key está suspendida');
    });

    it('shows the keys in the order the server gives by priority', () => {
      render(of(overview([GEMINI, storedKey()])));

      const names = Array.from(host.querySelectorAll('app-llm-provider-card .name')).map(name =>
        name.textContent?.trim(),
      );
      expect(names).toEqual(['OpenAI', 'Google Gemini']);
    });

    it('makes the backup the primary with one request and without reloading the keys', () => {
      service.reorder.mockReturnValue(
        of(
          overview([
            { ...GEMINI, priority: 1 },
            { ...storedKey(), priority: 2 },
          ]),
        ),
      );
      render(of(overview([storedKey(), GEMINI])));
      service.load.mockClear();

      button('Hacer principal').click();
      fixture.detectChanges();

      expect(service.reorder).toHaveBeenCalledWith(['gemini', 'openai']);
      expect(service.load).not.toHaveBeenCalled();
      const names = Array.from(host.querySelectorAll('app-llm-provider-card .name')).map(name =>
        name.textContent?.trim(),
      );
      expect(names).toEqual(['Google Gemini', 'OpenAI']);
    });

    it('deletes through the in-app confirmation, not window.confirm', () => {
      const nativeConfirm = vi.spyOn(window, 'confirm');
      service.remove.mockReturnValue(of(undefined));
      render(of(overview([storedKey()])));

      button('Eliminar').click();
      fixture.detectChanges();
      const modal = fixture.debugElement.query(el => el.name === 'app-llm-remove-provider-modal');
      expect(service.remove).not.toHaveBeenCalled();
      expect(host.textContent).toContain('Vas a eliminar tu key de OpenAI');
      modal.triggerEventHandler('confirmed', undefined);
      fixture.detectChanges();

      expect(service.remove).toHaveBeenCalledWith('openai');
      expect(nativeConfirm).not.toHaveBeenCalled();
      expect(host.textContent).not.toContain('sk-...7890');
    });

    it('promotes the backup to primary on screen when the primary is deleted', () => {
      service.remove.mockReturnValue(of(undefined));
      render(of(overview([storedKey(), GEMINI])));

      button('Eliminar').click();
      fixture.detectChanges();
      fixture.debugElement
        .query(el => el.name === 'app-llm-remove-provider-modal')
        .triggerEventHandler('confirmed', undefined);
      fixture.detectChanges();

      expect(host.querySelectorAll('app-llm-provider-card')).toHaveLength(1);
      expect(host.textContent).toContain('Google Gemini');
      expect(host.textContent).not.toContain('Hacer principal');
    });
  });

  describe('the providers on offer (AC-75)', () => {
    function optionLabels(): string[] {
      const select = fixture.debugElement.query(el => el.name === 'generic-select');
      return (select.componentInstance as { options(): { label: string }[] })
        .options()
        .map(option => option.label);
    }

    it('offers only the providers some course admits', () => {
      render(of(overview()), of(view(['gemini'])));

      expect(optionLabels()).toEqual(['Google Gemini']);
    });

    it('still shows and deletes a stored key of a provider no course admits', () => {
      service.remove.mockReturnValue(of(undefined));
      render(of(overview([storedKey()])), of(view(['gemini'])));

      expect(host.textContent).toContain('sk-...7890');
      expect(host.textContent).toContain('Ningún curso admite este proveedor');

      button('Eliminar').click();
      fixture.detectChanges();
      fixture.debugElement
        .query(el => el.name === 'app-llm-remove-provider-modal')
        .triggerEventHandler('confirmed', undefined);

      expect(service.remove).toHaveBeenCalledWith('openai');
    });

    it('explains that the backup needs a second provider when only one is admitted', () => {
      render(of(overview()), of(view(['openai'])));

      expect(host.textContent).toContain('Para tener una key de respaldo necesitás un segundo');
    });

    it('does not explain it when two providers are on offer', () => {
      render(of(overview()));

      expect(host.textContent).not.toContain('Para tener una key de respaldo necesitás');
    });

    it('offers nothing when no course admits a provider', () => {
      render(of(overview()), of(view([], [])));

      expect(host.querySelector('generic-input')).toBeNull();
      expect(host.textContent).toContain('Ninguno de tus cursos admite keys propias');
    });
  });

  describe('"En tus cursos" (AC-75)', () => {
    it('shows one line per course when the three levels agree', () => {
      render(of(overview([storedKey()])));

      expect(host.textContent).toContain('Programación 1');
      expect(host.textContent).toContain('Se usa tu key principal de OpenAI.');
      expect(host.querySelectorAll('app-assistant-key-courses .line')).toHaveLength(1);
    });

    it('shows one line per level when they differ, and why no key of yours is used', () => {
      const mixed = course('c1');
      render(
        of(overview([storedKey()])),
        of(
          view(
            ['openai', 'gemini'],
            [
              {
                ...mixed,
                levels: [
                  mixed.levels[0],
                  {
                    ...mixed.levels[1],
                    source: 'SYSTEM',
                    provider: null,
                    skippedKeys: [{ provider: 'openai', reason: 'quota_cooldown' }],
                  },
                  { ...mixed.levels[2], source: 'STUDENT_BACKUP', provider: 'gemini' },
                ],
              },
            ],
          ),
        ),
      );

      expect(host.querySelectorAll('app-assistant-key-courses .line')).toHaveLength(3);
      expect(host.textContent).toContain('Tutor socrático');
      expect(host.textContent).toContain('Se usa tu key de respaldo de Google Gemini.');
      expect(host.textContent).toContain(
        'No se usa ninguna de tus keys; se usa la de la plataforma.',
      );
      expect(host.textContent).toContain('OpenAI: tu key está sin cuota ahora');
    });

    it('says why a level answers with no key at all', () => {
      render(
        of(overview([storedKey()])),
        of(
          view(
            ['openai'],
            [
              course('c1', {
                source: 'NONE',
                provider: null,
                unavailableReason: 'FUNCTION_DISABLED',
              }),
            ],
          ),
        ),
      );

      expect(host.textContent).toContain('la función está desactivada');
    });

    it('shows an error with a retry when the view cannot be loaded', () => {
      render(
        of(overview([storedKey()])),
        throwError(() => new HttpErrorResponse({ status: 503 })),
      );

      expect(host.textContent).toContain('No pudimos cargar qué key se usa en tus cursos');
      expect(host.querySelector('app-assistant-key-courses')).toBeNull();
    });
  });

  describe('errors on save and delete (AC-29)', () => {
    it('tells the provider rejection by its reason when the key is not stored (424)', () => {
      service.save.mockReturnValue(
        failure(424, { code: 'LLM_STUDENT_KEY', reason: 'STUDENT_KEY_INVALID' }),
      );
      render(of(overview()));

      save();

      expect(host.textContent).toContain('Tu proveedor rechazó la key. No se guardó nada.');
      expect(keyInput().value).toBe('');
    });

    it.each([
      ['STUDENT_KEY_REQUIRED', 'Necesitás cargar una key para continuar.'],
      ['STUDENT_KEY_CHANGED', 'La key cambió durante el turno. Iniciá otro turno.'],
      ['STUDENT_KEY_SUSPENDED', 'La key está suspendida. Revisala o cargá otra.'],
    ])('tells the shared reason %s by its specific message', (reason, message) => {
      service.test.mockReturnValue(failure(409, { code: 'LLM_STUDENT_KEY', reason }));
      render(of(overview([storedKey()])));

      button('Probar').click();
      fixture.detectChanges();

      expect(host.textContent).toContain(message);
    });

    it('tells a missing consent (422) by its reason', () => {
      service.save.mockReturnValue(failure(422, { reason: 'STUDENT_KEY_CONSENT_REQUIRED' }));
      render(of(overview()));

      save();

      expect(host.textContent).toContain('Tenés que aceptar el uso de tu propia key');
    });

    it('tells a wrong key format (422) by the code of the field', () => {
      service.save.mockReturnValue(
        failure(422, {
          code: 'VALIDATION_ERROR',
          errors: [{ field: 'api_key', code: 'STUDENT_KEY_FORMAT' }],
        }),
      );
      render(of(overview()));

      save();

      expect(host.textContent).toContain('no tiene el formato de ese proveedor');
    });

    it('tells a wrong key length (422) by the code of the field', () => {
      service.save.mockReturnValue(
        failure(422, {
          code: 'VALIDATION_ERROR',
          errors: [{ field: 'api_key', code: 'STUDENT_KEY_LENGTH' }],
        }),
      );
      render(of(overview()));

      save();

      expect(host.textContent).toContain('largo inválido');
    });

    it('tells a provider that is gone (404) on save and says what to do', () => {
      service.save.mockReturnValue(failure(404, {}));
      render(of(overview()));

      save();

      expect(host.textContent).toContain('Ese proveedor ya no está disponible para vos');
      expect(host.textContent).toContain('Elegí otro de la lista o actualizá la pantalla');
    });

    it('tells a key that is gone (404) on delete and refreshes the list', () => {
      service.remove.mockReturnValue(failure(404, {}));
      render(of(overview([storedKey()])));
      service.load.mockReturnValue(of(overview()));

      button('Eliminar').click();
      fixture.detectChanges();
      fixture.debugElement
        .query(el => el.name === 'app-llm-remove-provider-modal')
        .triggerEventHandler('confirmed', undefined);
      fixture.detectChanges();

      expect(host.textContent).toContain('Esa key ya no existe');
      expect(host.textContent).not.toContain('sk-...7890');
    });

    it('tells an invalid delete (422) apart from a missing one', () => {
      service.remove.mockReturnValue(failure(422, {}));
      render(of(overview([storedKey()])));

      button('Eliminar').click();
      fixture.detectChanges();
      fixture.debugElement
        .query(el => el.name === 'app-llm-remove-provider-modal')
        .triggerEventHandler('confirmed', undefined);
      fixture.detectChanges();

      expect(host.textContent).toContain('No pudimos eliminar la key');
    });

    it('says when to try again after a 429, in seconds', () => {
      service.save.mockReturnValue(
        failure(429, { code: 'LLM_STUDENT_KEY_RATE_LIMITED', action: 'SAVE', retryAfter: 45 }),
      );
      render(of(overview()));

      save();

      expect(host.textContent).toContain('Volvé a intentar en 45 s');
    });

    it('says when to try again after a 429 on a test, in minutes', () => {
      service.test.mockReturnValue(
        failure(429, {
          code: 'LLM_STUDENT_KEY_RATE_LIMITED',
          action: 'CONNECTION_TEST',
          retry_after: 130,
        }),
      );
      render(of(overview([storedKey()])));

      button('Probar conexión').click();
      fixture.detectChanges();

      expect(host.textContent).toContain('demasiadas pruebas de conexión');
      expect(host.textContent).toContain('Volvé a intentar en 3 min');
    });

    it('tells a failed reorder (422) and refreshes the keys', () => {
      service.reorder.mockReturnValue(failure(422, {}));
      render(of(overview([storedKey(), GEMINI])));

      button('Hacer principal').click();
      fixture.detectChanges();

      expect(host.textContent).toContain('El orden no coincide con tus keys guardadas');
    });
  });

  it('shows a load error on a network failure', () => {
    render(throwError(() => new HttpErrorResponse({ status: 0 })));
    expect(host.querySelector('section.page')).not.toBeNull();
    expect(host.querySelector('generic-callout[tone="danger"]')).not.toBeNull();
  });

  it('hides the page when the endpoint returns 404', () => {
    render(throwError(() => new HttpErrorResponse({ status: 404 })));

    expect(host.querySelector('section.page')).toBeNull();
    expect(host.querySelector('input')).toBeNull();
  });

  describe('session reset', () => {
    it('goes back to the initial state and loads again for the next person', () => {
      service.load.mockReturnValue(of(overview([storedKey()])));
      service.courses.mockReturnValue(of(view(['openai'])));
      const facade = TestBed.inject(AssistantKeyFacade);
      facade.ensureLoaded();
      facade.loadCourses();
      expect(facade.status()).toBe('ready');
      expect(facade.keys().length).toBe(1);
      expect(facade.courses().length).toBe(1);

      resetSessionState();

      expect(facade.status()).toBe('loading');
      expect(facade.overview()).toBeNull();
      expect(facade.courses()).toEqual([]);
      expect(facade.coursesStatus()).toBe('loading');

      service.load.mockReturnValue(of(overview([])));
      facade.ensureLoaded();
      expect(service.load).toHaveBeenCalledTimes(2);
      expect(facade.keys()).toEqual([]);
    });
  });

  describe('ChatGPT (Codex)', () => {
    const CODEX = storedKey({ provider: 'chatgpt-codex', maskedKey: 'ChatGPT · plus' });

    function codexOverview(keys: AssistantKeyItem[] = []): AssistantKeyOverview {
      return {
        admittedProviders: [
          { provider: 'openai', label: 'OpenAI' },
          { provider: 'gemini', label: 'Google Gemini' },
          { provider: 'chatgpt-codex', label: 'ChatGPT (Codex)' },
        ],
        consentVersion: 'byok-v1',
        keys,
      };
    }

    function codexCard(): HTMLElement | null {
      return host.querySelector<HTMLElement>('app-chatgpt-codex-connect');
    }

    function codexConsent(): HTMLInputElement {
      return codexCard()!.querySelector<HTMLInputElement>('generic-checkbox input')!;
    }

    function codexButton(label: string): HTMLButtonElement {
      const found = Array.from(codexCard()!.querySelectorAll<HTMLButtonElement>('button')).find(
        candidate => (candidate.textContent ?? '').includes(label),
      );
      if (!found) throw new Error(`No Codex button "${label}"`);
      return found;
    }

    afterEach(() => vi.useRealTimers());

    it('shows the ChatGPT card only when a course admits chatgpt-codex', () => {
      render(of(codexOverview()), of(view(['openai'])));

      expect(codexCard()).toBeNull();

      fixture.destroy();
      render(of(codexOverview()), of(view(['openai', 'chatgpt-codex'])));

      expect(codexCard()).not.toBeNull();
    });

    it('the API key form never offers chatgpt-codex, also as default provider', () => {
      render(of(codexOverview()), of(view(['openai', 'gemini', 'chatgpt-codex'])));

      const select = fixture.debugElement.query(el => el.name === 'generic-select');
      const component = select.componentInstance as {
        options(): { value: string }[];
        value(): string;
      };
      expect(component.options().map(option => option.value)).toEqual(['openai', 'gemini']);
      expect(component.value()).toBe('openai');
    });

    it('with only chatgpt-codex offered there is no noneOffered callout', () => {
      render(of(codexOverview()), of(view(['chatgpt-codex'])));

      expect(codexCard()).not.toBeNull();
      expect(host.querySelector('generic-input')).toBeNull();
      expect(host.textContent).not.toContain('Ninguno de tus cursos admite keys propias');
    });

    it('connecting end to end: start, PENDING, CONNECTED reloads the keys and shows the new key', () => {
      vi.useFakeTimers();
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
      service.startCodexLogin.mockReturnValue(
        of({
          loginHandle: 'h-1',
          userCode: 'ABCD-1234',
          verificationUri: 'https://auth.openai.com/codex/device',
          intervalSeconds: 5,
          expiresAt,
        }),
      );
      service.pollCodexLogin
        .mockReturnValueOnce(of({ status: 'PENDING' }))
        .mockReturnValue(of({ status: 'CONNECTED', key: CODEX }));
      render(of(codexOverview()), of(view(['openai', 'chatgpt-codex'])));
      service.load.mockReturnValue(of(codexOverview([CODEX])));
      service.load.mockClear();

      codexConsent().click();
      fixture.detectChanges();
      codexButton('Conectar con ChatGPT').click();
      fixture.detectChanges();

      expect(service.startCodexLogin).toHaveBeenCalledWith('byok-v1');
      expect(codexCard()!.textContent).toContain('ABCD-1234');

      vi.advanceTimersByTime(5000);
      fixture.detectChanges();
      expect(service.pollCodexLogin).toHaveBeenCalledWith('h-1');
      expect(codexCard()!.textContent).toContain('Esperando que autorices');
      expect(service.load).not.toHaveBeenCalled();

      vi.advanceTimersByTime(5000);
      fixture.detectChanges();

      expect(codexCard()!.textContent).toContain('Tu cuenta de ChatGPT quedó conectada');
      expect(service.load).toHaveBeenCalledTimes(1);
      expect(host.textContent).toContain('ChatGPT · plus');
    });

    it('rotating the stored ChatGPT key focuses the Codex consent, not the API key form', () => {
      render(of(codexOverview([CODEX])), of(view(['openai', 'chatgpt-codex'])));

      fixture.debugElement
        .query(el => el.name === 'app-assistant-key-item')
        .triggerEventHandler('rotate', undefined);
      fixture.detectChanges();

      expect(codexCard()).not.toBeNull();
      expect(document.activeElement).toBe(codexConsent());
      expect(document.activeElement).not.toBe(keyInput());
    });

    it('OpenAI and Gemini behave as before', () => {
      service.save.mockReturnValue(of(storedKey()));
      render(of(codexOverview()), of(view(['openai', 'gemini', 'chatgpt-codex'])));

      type(SECRET);
      host.querySelector<HTMLInputElement>('form generic-checkbox input')!.click();
      fixture.detectChanges();
      button('Guardar key').click();
      fixture.detectChanges();

      expect(service.save).toHaveBeenCalledWith('openai', SECRET, 'byok-v1');
      expect(host.textContent).toContain('sk-...7890');
    });
  });
});
