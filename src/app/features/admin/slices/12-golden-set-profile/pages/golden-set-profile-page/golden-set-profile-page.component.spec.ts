import { HttpErrorResponse, HttpResourceRef } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';

import { GenericCallout } from '@2026-p4-fe/ui';

import { I18nPort } from '../../../../../../core/i18n';
import { provideSwitchableI18n } from '../../../../../../core/i18n/i18n-testing';
import { PermissionsService } from '../../../../../../core/services/permissions.service';

import { Subject } from 'rxjs';
import { vi } from 'vitest';

import { InstitutionalGoldenSetsService } from '../../../12-golden-set-cases/data-access/institutional-golden-sets.service';
import { RubricTemplatesService } from '../../../21-rubric-templates/data-access/rubric-templates.service';
import { CalibrationProfileService } from '../../data-access/calibration-profile.service';
import { GoldenSetProfilePageComponent } from './golden-set-profile-page.component';

interface ResourceState {
  value?: unknown;
  isLoading?: boolean;
  error?: unknown;
}

interface FakeResource {
  value: () => unknown;
  hasValue: () => boolean;
  isLoading: () => boolean;
  error: () => unknown;
  reload: () => boolean;
  reloadCalls: number;
  /** Moves the resource to another state, as a reload would. */
  set: (state: ResourceState) => void;
}

function stubResource(initial: ResourceState): FakeResource {
  const state = signal(initial);
  const fake: FakeResource = {
    value: () => state().value,
    hasValue: () => state().value !== undefined,
    isLoading: () => state().isLoading ?? false,
    error: () => state().error,
    set: next => state.set(next),
    reload: () => {
      fake.reloadCalls++;
      return true;
    },
    reloadCalls: 0,
  };
  return fake;
}

const PROFILE = {
  goldenSetVersionId: '9b1e2c3a-0000-4000-8000-000000000020',
  rubricVersionId: '9b1e2c3a-0000-4000-8000-000000000010',
  configuredAt: '2026-10-04T12:00:00Z',
  extra: { kept: true },
};

/** The published versions the admin can pick, as the two lists answer them. */
const TEMPLATES = {
  items: [
    {
      id: PROFILE.rubricVersionId,
      family_id: 'f-r',
      name: 'Rúbrica institucional',
      version: 2,
      state: 'PUBLISHED',
    },
    {
      id: 'rubric-draft',
      family_id: 'f-r',
      name: 'Rúbrica institucional',
      version: 3,
      state: 'DRAFT',
    },
  ],
};
const GOLDEN_SETS = {
  items: [
    {
      id: PROFILE.goldenSetVersionId,
      family_id: 'f-g',
      name: 'Golden set 2026',
      version: 1,
      state: 'PUBLISHED',
      cases: [{}, {}, {}],
    },
    {
      id: 'gs-2',
      family_id: 'f-g',
      name: 'Golden set 2026',
      version: 2,
      state: 'PUBLISHED',
      cases: [{}, {}, {}, {}],
    },
  ],
};

interface SetupResult {
  fixture: ComponentFixture<GoldenSetProfilePageComponent>;
  profileResource: FakeResource;
  configureMock: ReturnType<typeof vi.fn>;
  configureSubject: Subject<void>;
  templatesList: { reloads: number };
}

/** A list resource as `safe()` of course-calibration shapes it. */
function stubList(value: unknown, error?: unknown): object & { reloads: number } {
  const list = {
    reloads: 0,
    value: (): unknown => (error ? undefined : value),
    isLoading: (): boolean => false,
    error: (): unknown => error,
    reload: (): boolean => {
      list.reloads += 1;
      return true;
    },
  };
  return list;
}

function setup(
  state: ResourceState = { value: PROFILE },
  lists: { templates?: unknown; goldenSets?: unknown; templatesError?: unknown } = {},
  isAdmin = true,
  canReadGoldenSet = true,
): SetupResult {
  const profileResource = stubResource(state);
  const templatesList = stubList(lists.templates ?? TEMPLATES, lists.templatesError);
  const configureSubject = new Subject<void>();
  const configureMock = vi.fn(() => configureSubject.asObservable());

  TestBed.configureTestingModule({
    imports: [GoldenSetProfilePageComponent],
    providers: [
      provideRouter([]),
      provideSwitchableI18n(),
      {
        provide: PermissionsService,
        useValue: {
          can: (capability: string): boolean =>
            capability === 'viewInstitutionalGoldenSet' ? canReadGoldenSet : isAdmin,
        },
      },
      {
        provide: CalibrationProfileService,
        useValue: {
          profileResource: (): HttpResourceRef<unknown> =>
            profileResource as unknown as HttpResourceRef<unknown>,
          configure: configureMock,
        },
      },
      {
        provide: RubricTemplatesService,
        useValue: {
          templatesResource: (): object => templatesList,
        },
      },
      {
        provide: InstitutionalGoldenSetsService,
        useValue: { goldenSetsResource: (): object => stubList(lists.goldenSets ?? GOLDEN_SETS) },
      },
    ],
  });

  const fixture = TestBed.createComponent(GoldenSetProfilePageComponent);
  fixture.detectChanges();
  return { fixture, profileResource, configureMock, configureSubject, templatesList };
}

function host(fixture: ComponentFixture<GoldenSetProfilePageComponent>): HTMLElement {
  return fixture.nativeElement as HTMLElement;
}

function calloutOf(fixture: ComponentFixture<GoldenSetProfilePageComponent>): GenericCallout {
  return fixture.debugElement.query(By.directive(GenericCallout))
    .componentInstance as GenericCallout;
}

function retryButton(
  fixture: ComponentFixture<GoldenSetProfilePageComponent>,
): HTMLButtonElement | undefined {
  return Array.from(host(fixture).querySelectorAll('button')).find(button =>
    button.textContent?.includes('Reintentar'),
  );
}

describe('GoldenSetProfilePageComponent', () => {
  it('lists the profile as definitions, naming the golden set and the rubric, then the rest', () => {
    const { fixture } = setup();

    const terms = Array.from(host(fixture).querySelectorAll('dt')).map(dt =>
      dt.textContent?.trim(),
    );
    const details = Array.from(host(fixture).querySelectorAll('dd')).map(dd =>
      dd.textContent?.trim(),
    );

    expect(terms).toEqual([
      'Versión del golden set',
      'Versión de la rúbrica',
      'Configurado el',
      'extra.kept',
    ]);
    expect(details).toEqual([
      'Golden set 2026 · versión 1 · 3 casos',
      'Rúbrica institucional · versión 2',
      '2026-10-04T12:00:00Z',
      'true',
    ]);
  });

  it('keeps the names of the fields in the active language after switching it', async () => {
    const { fixture } = setup();

    await TestBed.inject(I18nPort).setLang('en');
    fixture.detectChanges();

    const terms = Array.from(host(fixture).querySelectorAll('dt')).map(dt =>
      dt.textContent?.trim(),
    );

    expect(terms).toEqual(['Golden set version', 'Rubric version', 'Configured at', 'extra.kept']);
  });

  describe('help', () => {
    const helpButtons = (
      fixture: ComponentFixture<GoldenSetProfilePageComponent>,
    ): HTMLButtonElement[] =>
      Array.from(
        host(fixture).querySelectorAll<HTMLButtonElement>('app-help-hint button[aria-haspopup]'),
      );

    it('explains the page with one help beside its heading, never inside it', () => {
      // GIVEN
      const { fixture } = setup();

      // WHEN
      const buttons = helpButtons(fixture);

      // THEN
      expect(buttons.length).toBe(1);
      expect(buttons[0].getAttribute('aria-label')).toBe(
        'Ayuda: Perfil de calibración institucional',
      );
      expect(buttons[0].closest('h1, h2, h3, [role="heading"]')).toBeNull();
    });

    it('keeps the help while there is no profile yet and while it fails', () => {
      // GIVEN / WHEN a 409 means there is no profile; any other failure is shown as a notice
      const missing = setup({ error: new HttpErrorResponse({ status: 409 }) });
      const missingButtons = helpButtons(missing.fixture).length;
      TestBed.resetTestingModule();
      const failed = setup({ error: new HttpErrorResponse({ status: 500 }) });

      // THEN
      expect(missingButtons).toBe(1);
      expect(helpButtons(failed.fixture).length).toBe(1);
    });

    it('opens the help and reads its three steps, the last one closing it', async () => {
      // GIVEN
      const { fixture } = setup();
      helpButtons(fixture)[0].click();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      // WHEN it goes forward through the steps with the right arrow and closes with the cross
      const steps: string[] = [];
      for (let index = 0; index < 3; index++) {
        steps.push(document.querySelector('[role="dialog"] .step')?.textContent?.trim() ?? '');
        const navigation = document.querySelectorAll<HTMLButtonElement>(
          '[role="dialog"] .nav button',
        );
        const closeCross = document.querySelector<HTMLButtonElement>(
          '[role="dialog"] button[aria-label="Cerrar la ayuda"]',
        );
        (index < 2 ? navigation[navigation.length - 1] : closeCross)?.click();
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
      }

      // THEN
      expect(steps).toEqual([
        'Es el golden set y la rúbrica con los que se calibran los modelos de la plataforma antes de usarlos como evaluador.',
        'El golden set son casos con puntajes humanos de referencia; la rúbrica define qué se puntúa y cuánto pesa cada dimensión.',
        'Cada línea muestra la versión en uso y cuándo se configuró; una versión publicada no cambia, editarla crea otra.',
      ]);
      expect(document.querySelector('[role="dialog"]')).toBeNull();
    });
  });

  it('names the page with its only level 1 heading', () => {
    const { fixture } = setup();

    const title = host(fixture).querySelector('generic-title [role="heading"]');

    expect(title?.textContent).toContain('Perfil de calibración institucional');
    expect(title?.getAttribute('aria-level')).toBe('1');
    expect(host(fixture).querySelectorAll('[aria-level="1"]').length).toBe(1);
  });

  it('puts the loading heading one level under the page title', () => {
    const { fixture } = setup({ isLoading: true });

    const heading = host(fixture).querySelector('generic-page-loading [aria-level]');

    expect(heading?.getAttribute('aria-level')).toBe('2');
  });

  it('shows the page loading and no profile while it loads, and marks the section as busy', () => {
    const { fixture } = setup({ isLoading: true });

    expect(host(fixture).querySelector('generic-page-loading')?.textContent).toContain(
      'Cargando el perfil de calibración…',
    );
    expect(host(fixture).querySelector('dl')).toBeNull();
    expect(host(fixture).querySelector('section')?.getAttribute('aria-busy')).toBe('true');
  });

  it('does not mark the section as busy once it has loaded', () => {
    const { fixture } = setup();

    expect(host(fixture).querySelector('section')?.getAttribute('aria-busy')).toBe('false');
  });

  it('says there is no profile yet when llm-service answers 409 for it, without a failure', () => {
    const { fixture } = setup({
      error: new HttpErrorResponse({
        status: 409,
        error: { detail: 'No hay perfil institucional configurado' },
      }),
    });

    expect(host(fixture).textContent).toContain('Sin perfil de calibración');
    expect(host(fixture).querySelector('generic-callout')).toBeNull();
  });

  it('says there is no profile yet when the answer is empty', () => {
    const { fixture } = setup({ value: null });

    expect(host(fixture).textContent).toContain('Sin perfil de calibración');
    expect(host(fixture).querySelector('dl')).toBeNull();
    expect(host(fixture).querySelector('generic-callout')).toBeNull();
  });

  it('also says there is no profile for an object with no fields', () => {
    const { fixture } = setup({ value: {} });

    expect(host(fixture).textContent).toContain('Sin perfil de calibración');
  });

  describe('when the calibration cannot run now (503)', () => {
    const notConfigured = new HttpErrorResponse({
      status: 503,
      error: { detail: 'No hay política de presupuesto para EVALUATOR' },
    });

    it('is an expected state: an amber notice that says why, without raw service detail', () => {
      const { fixture } = setup({ error: notConfigured });

      expect(calloutOf(fixture).tone()).toBe('warning');
      expect(host(fixture).textContent).toContain('Calibración no disponible');
      expect(host(fixture).textContent).toContain(
        'La calibración no está disponible ahora: falta la política de presupuesto del evaluador o el proveedor no responde.',
      );
      expect(host(fixture).textContent).not.toContain(
        'No se pudo cargar la información de calibración',
      );
      expect(host(fixture).textContent).not.toContain(
        'No hay política de presupuesto para EVALUATOR',
      );
      expect(host(fixture).textContent).not.toContain('Reintentá en unos minutos');
      expect(host(fixture).querySelector('dl')).toBeNull();
    });

    it('offers the retry inside the notice, and it reloads the profile', () => {
      const { fixture, profileResource } = setup({ error: notConfigured });

      const inside = host(fixture).querySelector('generic-callout button');
      expect(inside).not.toBeNull();
      retryButton(fixture)!.click();

      expect(profileResource.reloadCalls).toBe(1);
    });
  });

  it('uses the safe localized fallback for other HTTP failures, in red', () => {
    const { fixture } = setup({
      error: new HttpErrorResponse({
        status: 403,
        error: { detail: 'Solo ADMIN puede ver la calibración institucional' },
      }),
    });

    expect(calloutOf(fixture).tone()).toBe('danger');
    expect(host(fixture).textContent).toContain('No se pudo cargar el perfil de calibración');
    expect(host(fixture).textContent).toContain(
      'No se pudo cargar la información de calibración. Intentá de nuevo.',
    );
    expect(host(fixture).textContent).not.toContain(
      'Solo ADMIN puede ver la calibración institucional',
    );
  });

  it('says there is no connection, in red, when the request got no answer', () => {
    const { fixture } = setup({ error: new HttpErrorResponse({ status: 0 }) });

    expect(calloutOf(fixture).tone()).toBe('danger');
    expect(host(fixture).textContent).toContain(
      'No hay conexión con el servidor. Revisá tu red e intentá de nuevo.',
    );
    expect(host(fixture).textContent).not.toContain('(0)');
  });

  it('hides the backend message and offers a retry for a server failure', () => {
    const { fixture, profileResource } = setup({
      error: new HttpErrorResponse({
        status: 500,
        error: { message: 'Algo falló en el servidor' },
      }),
    });

    expect(calloutOf(fixture).tone()).toBe('danger');
    expect(host(fixture).textContent).toContain(
      'No se pudo cargar la información de calibración. Intentá de nuevo.',
    );
    expect(host(fixture).textContent).not.toContain('Algo falló en el servidor');
    retryButton(fixture)!.click();
    expect(profileResource.reloadCalls).toBe(1);
  });

  it('does not expose the HTTP status when the failure carries no message', () => {
    const { fixture } = setup({ error: new HttpErrorResponse({ status: 500 }) });

    expect(host(fixture).textContent).toContain(
      'No se pudo cargar la información de calibración. Intentá de nuevo.',
    );
  });

  it('links to the calibration screens that remain, styled as kit buttons', () => {
    const { fixture } = setup();

    const runs = host(fixture).querySelector('a[href="/admin/llm/golden-set/runs"]');
    const templates = host(fixture).querySelector(
      'a[href="/admin/llm/golden-set/rubric-templates"]',
    );
    const cases = host(fixture).querySelector('a[href="/admin/llm/golden-set/cases"]');

    expect(runs?.classList.contains('tpi-btn')).toBe(true);
    expect(templates?.classList.contains('tpi-btn')).toBe(true);
    expect(cases?.classList.contains('tpi-btn')).toBe(true);
    expect(host(fixture).querySelector('a[href="/admin/llm/golden-set/governance"]')).toBeNull();
  });

  it('shows the profile inside a kit card, without the loading or an empty state', () => {
    const { fixture } = setup();

    expect(host(fixture).querySelector('generic-card generic-data-list')).not.toBeNull();
    expect(host(fixture).querySelector('generic-page-loading')?.textContent?.trim()).toBe('');
    expect(host(fixture).querySelector('generic-empty-state')).toBeNull();
  });

  it('hides the governance and the templates from a reader who is not ADMIN', () => {
    const { fixture } = setup({ value: PROFILE }, {}, false);

    expect(host(fixture).querySelector('a[href="/admin/llm/golden-set/runs"]')).not.toBeNull();
    expect(host(fixture).querySelector('a[href="/admin/llm/golden-set/governance"]')).toBeNull();
    expect(
      host(fixture).querySelector('a[href="/admin/llm/golden-set/rubric-templates"]'),
    ).toBeNull();
  });

  it('links to the institutional rubric templates', () => {
    const { fixture } = setup();

    const link = host(fixture).querySelector('a[href="/admin/llm/golden-set/rubric-templates"]');

    expect(link).not.toBeNull();
  });

  describe('picking the pair', () => {
    it('starts on the saved profile and names the versions instead of showing their ids', () => {
      const { fixture } = setup();
      const component = fixture.componentInstance;

      expect(component.rubricChoice()).toBe(PROFILE.rubricVersionId);
      expect(component.goldenSetChoice()).toBe(PROFILE.goldenSetVersionId);
      expect(component.rubricOptions().map(option => option.value)).toEqual([
        PROFILE.rubricVersionId,
      ]);
      expect(component.dirty()).toBe(false);
      const text = host(fixture).textContent ?? '';
      expect(text).toContain('Rúbrica institucional · versión 2');
      expect(text).toContain('Golden set 2026 · versión 1 · 3 casos');
      expect(text).not.toContain(PROFILE.rubricVersionId);
    });

    it('saves the picked pair as llm-service expects it and reloads the profile', () => {
      const { fixture, configureMock, configureSubject, profileResource } = setup();
      const component = fixture.componentInstance;

      component.goldenSetChoice.set('gs-2');
      expect(component.dirty()).toBe(true);
      component.save();
      configureSubject.next();
      configureSubject.complete();
      fixture.detectChanges();

      expect(configureMock).toHaveBeenCalledWith({
        goldenSetVersionId: 'gs-2',
        rubricVersionId: PROFILE.rubricVersionId,
      });
      expect(profileResource.reloadCalls).toBe(1);
      expect(component.saved()).toBe(true);
    });

    it('a pick changed after a save hides the "saved" notice', () => {
      const { fixture, configureSubject } = setup();
      const component = fixture.componentInstance;

      component.pickGoldenSet('gs-2');
      component.save();
      configureSubject.next();
      configureSubject.complete();
      expect(component.saved()).toBe(true);

      component.pickRubric('rv-other');
      expect(component.saved()).toBe(false);
      expect(component.rubricChoice()).toBe('rv-other');
    });

    it('names a saved golden set a newer version replaced instead of showing its id', () => {
      const replaced = {
        id: 'gs-old',
        family_id: 'f-g',
        name: 'Golden set 2025',
        version: 4,
        state: 'SUPERSEDED',
        cases: [{}, {}, {}],
      };
      const { fixture } = setup(
        { value: { ...PROFILE, goldenSetVersionId: 'gs-old' } },
        { goldenSets: { items: [...GOLDEN_SETS.items, replaced] } },
      );
      const component = fixture.componentInstance;

      const text = host(fixture).textContent ?? '';
      expect(text).toContain('Golden set 2025 · versión 4 · 3 casos');
      expect(text).not.toContain('gs-old');
      expect(component.goldenSetOptions().map(option => option.value)).not.toContain('gs-old');
    });

    it('a saved version that is no longer published starts the pick on a published one', () => {
      const superseded = { ...PROFILE, goldenSetVersionId: 'gs-old' };
      const { fixture, configureMock } = setup({ value: superseded });
      const component = fixture.componentInstance;

      expect(component.goldenSetChoice()).toBe(component.goldenSetOptions()[0].value);
      expect(component.dirty()).toBe(true);
      component.save();
      expect(configureMock).toHaveBeenCalledWith({
        goldenSetVersionId: component.goldenSetOptions()[0].value,
        rubricVersionId: PROFILE.rubricVersionId,
      });
    });

    it('the first save keeps the form and its notice on screen while the profile reloads', () => {
      const { fixture, configureSubject, profileResource } = setup({
        error: new HttpErrorResponse({ status: 409 }),
      });
      const component = fixture.componentInstance;

      component.save();
      configureSubject.next();
      profileResource.set({ isLoading: true });
      fixture.detectChanges();

      expect(component.profileKnown()).toBe(true);
      expect(host(fixture).querySelector('form.profile-form')).not.toBeNull();
      expect(component.saved()).toBe(true);

      profileResource.set({ error: new HttpErrorResponse({ status: 500 }) });
      fixture.detectChanges();
      expect(component.profileKnown()).toBe(false);
    });

    it('explains that nothing can be picked while a list has no published version', () => {
      const { fixture } = setup({ value: PROFILE }, { goldenSets: { items: [] } });

      expect(fixture.componentInstance.canPick()).toBe(false);
      expect(host(fixture).querySelector('form.profile-form')).toBeNull();
    });

    it('the first profile starts on the first published versions and can be saved', () => {
      const { fixture, configureMock } = setup({ value: {} });
      const component = fixture.componentInstance;

      const firstGoldenSet = component.goldenSetOptions()[0].value;
      expect(component.rubricChoice()).toBe(PROFILE.rubricVersionId);
      expect(component.goldenSetChoice()).toBe(firstGoldenSet);
      expect(component.dirty()).toBe(true);
      const submit = host(fixture).querySelector<HTMLButtonElement>('form.profile-form button');
      expect(submit?.disabled).toBe(false);

      component.save();

      expect(configureMock).toHaveBeenCalledWith({
        goldenSetVersionId: firstGoldenSet,
        rubricVersionId: PROFILE.rubricVersionId,
      });
    });

    it('keeps the form closed while the profile loads, so nothing replaces it unseen', () => {
      const { fixture, configureMock } = setup({ isLoading: true });

      expect(fixture.componentInstance.profileKnown()).toBe(false);
      expect(host(fixture).querySelector('form.profile-form')).toBeNull();
      fixture.componentInstance.save();
      expect(configureMock).not.toHaveBeenCalled();
    });

    it('keeps the form closed when the profile failed to load, and never saves over it', () => {
      const { fixture, configureMock } = setup({ error: new HttpErrorResponse({ status: 500 }) });

      expect(fixture.componentInstance.profileKnown()).toBe(false);
      expect(host(fixture).querySelector('form.profile-form')).toBeNull();
      fixture.componentInstance.save();
      expect(configureMock).not.toHaveBeenCalled();
    });

    it('opens the form when llm-service says there is no profile yet', () => {
      const { fixture } = setup({ error: new HttpErrorResponse({ status: 409 }) });

      expect(fixture.componentInstance.profileKnown()).toBe(true);
      expect(host(fixture).querySelector('form.profile-form')).not.toBeNull();
    });

    it('says which pick is missing instead of saving nothing in silence', () => {
      const { fixture, configureMock } = setup();
      const component = fixture.componentInstance;

      component.goldenSetChoice.set('');
      component.save();

      expect(configureMock).not.toHaveBeenCalled();
      expect(component.saveError()).toBe(
        'Elegí una plantilla de rúbrica y un golden set publicados.',
      );
    });

    it('a failed list shows the failure with a retry, not "nothing to pick"', () => {
      const { fixture, templatesList } = setup(
        { value: PROFILE },
        { templatesError: new Error('down') },
      );

      expect(fixture.componentInstance.listsFailed()).toBe(true);
      expect(host(fixture).querySelector('form.profile-form')).toBeNull();
      const text = host(fixture).textContent ?? '';
      expect(text).not.toContain('Hace falta al menos una plantilla');
      expect(text).toContain('No se pudieron cargar las plantillas de rúbrica');
      retryButton(fixture)?.click();
      expect(templatesList.reloads).toBe(1);
    });
  });
});

describe('GoldenSet profile navigation permissions', () => {
  it('does not offer the cases link with calibration access alone', () => {
    const { fixture } = setup({ value: PROFILE }, {}, true, false);
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('a[href="/admin/llm/golden-set/cases"]'),
    ).toBeNull();
  });
});
