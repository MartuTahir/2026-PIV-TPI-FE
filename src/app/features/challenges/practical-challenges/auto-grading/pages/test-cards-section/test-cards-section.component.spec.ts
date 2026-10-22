import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { I18nPort } from '../../../../../../core/i18n/i18n.port';
import { provideFakeI18n, spanishSubset } from '../../../../../../core/i18n/i18n-testing';
import { GradingProfilesWire } from '../../data-access/auto-grading.models';
import { AutoGradingStore } from '../../data-access/auto-grading.store';
import { provideLangTaggedI18n } from '../../testing/lang-tagged-i18n';
import { TestCardsSectionComponent } from './test-cards-section.component';

const PROFILES: GradingProfilesWire = {
  profiles: [
    {
      id: 'java21-junit',
      display_name: 'Java 21 + JUnit 5',
      desktop_toolchain_image: null,
      card_types: [
        { id: 'methods', label: 'Métodos específicos', selectors: [] },
        { id: 'class', label: 'Clase completa', selectors: [] },
      ],
      limits: {
        default_timeout_sec: 120,
        max_timeout_sec: 120,
        timeout_options_sec: [30, 60, 120],
        default_memory_mb: 1024,
        max_memory_mb: 1024,
        memory_options_mb: [256, 512, 1024],
      },
    },
  ],
};

describe('TestCardsSectionComponent', () => {
  let fixture: ComponentFixture<TestCardsSectionComponent>;
  let host: HTMLElement;
  let store: InstanceType<typeof AutoGradingStore>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [TestCardsSectionComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideFakeI18n(spanishSubset('autoGrading', 'grading', 'core.helpHint')),
      ],
    });
    store = TestBed.inject(AutoGradingStore);
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(TestCardsSectionComponent);
    host = fixture.nativeElement as HTMLElement;
  });

  afterEach(() => {
    store.reset();
  });

  async function loadProfiles(): Promise<void> {
    store.loadProfiles();
    // The profiles resource is lazy: reading its status and running the effects sends the request.
    store.profilesStatus();
    TestBed.tick();
    http.expectOne(request => request.url.endsWith('/grading/profiles')).flush(PROFILES);
    await new Promise(resolve => setTimeout(resolve));
    TestBed.tick();
    fixture.detectChanges();
  }

  const headers = (): string[] =>
    Array.from(host.querySelectorAll('app-test-card generic-title')).map(
      title => title.textContent?.trim() ?? '',
    );

  it('disables "Agregar prueba" as a primary button with its reason while no profile is selected', () => {
    fixture.detectChanges();

    const addBtn = host.querySelector<HTMLButtonElement>('[data-testid="add-card"] button');
    expect(addBtn?.disabled).toBe(true);
    const genericBtn = host.querySelector('[data-testid="add-card"]');
    expect(
      genericBtn?.getAttribute('variant') ?? genericBtn?.getAttribute('ng-reflect-variant'),
    ).toBe('primary');
    expect(host.textContent).toContain('Elegí un perfil de ejecución para agregar pruebas.');
  });

  it('renders a direct primary button with a single card type and adds the card without a dropdown', async () => {
    store.loadProfiles();
    store.profilesStatus();
    TestBed.tick();
    http
      .expectOne(request => request.url.endsWith('/grading/profiles'))
      .flush({
        profiles: [
          {
            id: 'single-type-profile',
            display_name: 'Single Profile',
            desktop_toolchain_image: null,
            card_types: [{ id: 'methods', label: 'Métodos específicos', selectors: [] }],
            limits: {
              default_timeout_sec: 60,
              max_timeout_sec: 60,
              timeout_options_sec: [60],
              default_memory_mb: 512,
              max_memory_mb: 512,
              memory_options_mb: [512],
            },
          },
        ],
      });
    await new Promise(resolve => setTimeout(resolve));
    TestBed.tick();
    fixture.detectChanges();

    expect(host.querySelector('generic-dropdown')).toBeNull();
    const addBtn = host.querySelector<HTMLButtonElement>('[data-testid="add-card"] button');
    expect(addBtn).not.toBeNull();
    expect(addBtn?.disabled).toBe(false);

    addBtn?.click();
    fixture.detectChanges();

    expect(store.cards().length).toBe(1);
    expect(store.cards()[0].typeId).toBe('methods');
  });

  it('marks all touched when validating from totals', async () => {
    await loadProfiles();
    store.addCard('methods', 'Prueba 1');
    store.updateCard(store.cards()[0].uid, { points: 100 });
    fixture.detectChanges();

    expect(store.allTouched()).toBe(false);
    host.querySelector<HTMLButtonElement>('[data-testid="validate"] button')?.click();
    fixture.detectChanges();

    expect(store.allTouched()).toBe(true);
  });

  it('puts the tests help beside the section heading, not inside it', () => {
    fixture.detectChanges();

    const trigger = host.querySelector<HTMLButtonElement>(
      '.test-cards-section > .title-row app-help-hint button',
    );
    expect(trigger?.getAttribute('aria-label')).toBe('Ayuda: Pruebas');
    expect(trigger?.closest('h1, h2, h3, h4, h5, h6, generic-title')).toBeNull();
  });

  it('labels each section instance with its own title id', () => {
    const other = TestBed.createComponent(TestCardsSectionComponent);
    other.detectChanges();
    fixture.detectChanges();

    const ids = [fixture, other].map(instance => {
      const element = instance.nativeElement as HTMLElement;
      const labelledBy = element.querySelector('section')?.getAttribute('aria-labelledby') ?? '';
      expect(element.querySelector(`generic-title[id="${labelledBy}"]`)).not.toBeNull();
      return labelledBy;
    });
    expect(ids[0]).not.toBe(ids[1]);
  });

  it('lists the profile card types and adds a card named after the count', async () => {
    await loadProfiles();

    host.querySelector<HTMLButtonElement>('generic-dropdown button')?.click();
    fixture.detectChanges();
    const items = Array.from(document.querySelectorAll<HTMLButtonElement>('[role="menuitem"]'));
    expect(items.map(item => item.textContent?.trim())).toEqual([
      'Métodos específicos',
      'Clase completa',
    ]);
    items[1].click();
    fixture.detectChanges();

    expect(store.cards().map(card => card.typeId)).toEqual(['class']);
    expect(headers()).toEqual(['Prueba 1 de 1: Prueba 1']);
  });

  it('moves a card and announces its new position', async () => {
    await loadProfiles();
    store.addCard('methods', 'Primera');
    store.addCard('methods', 'Segunda');
    fixture.detectChanges();

    host.querySelector<HTMLButtonElement>('[data-testid="move-down"]')?.click();
    fixture.detectChanges();

    expect(headers()).toEqual(['Prueba 1 de 2: Segunda', 'Prueba 2 de 2: Primera']);
    const status = host.querySelector('[role="status"][aria-live="polite"]');
    expect(status?.textContent?.trim()).toBe('Prueba 1 movida a la posición 2 de 2');
  });

  it('announces a second move with the same text again, as a new node', async () => {
    await loadProfiles();
    store.addCard('methods', 'Primera');
    store.addCard('methods', 'Segunda');
    fixture.detectChanges();
    const announcement = (): Element | null =>
      host.querySelector('[role="status"][aria-live="polite"] > *');

    host.querySelector<HTMLButtonElement>('[data-testid="move-down"]')?.click();
    fixture.detectChanges();
    const first = announcement();
    host.querySelector<HTMLButtonElement>('[data-testid="move-down"]')?.click();
    fixture.detectChanges();

    expect(first?.textContent?.trim()).toBe('Prueba 1 movida a la posición 2 de 2');
    expect(announcement()?.textContent?.trim()).toBe('Prueba 1 movida a la posición 2 de 2');
    expect(announcement()).not.toBe(first);
  });

  it('splits the points evenly across the cards', async () => {
    await loadProfiles();
    store.addCard('methods', 'Uno');
    store.addCard('methods', 'Dos');
    store.addCard('methods', 'Tres');
    fixture.detectChanges();

    host.querySelector<HTMLButtonElement>('[data-testid="split-evenly"] button')?.click();

    expect(store.cards().map(card => card.points)).toEqual([34, 33, 33]);
  });

  it('offers the private test classes of the template files in the cards', async () => {
    fixture.componentRef.setInput('testFiles', [
      {
        path: 'tests/src/test/java/ar/edu/utn/dijkstra/BasicDijkstraTest.java',
        content: 'class BasicDijkstraTest { @Test void testGrafoVacio() {} }',
      },
      { path: 'src/test/java/ar/edu/utn/visible/PublicTest.java', content: 'class PublicTest {}' },
    ]);
    await loadProfiles();
    store.addCard('class', 'Uno');
    fixture.detectChanges();

    const options = Array.from(
      host.querySelectorAll('app-class-methods-selector select option'),
    ).map(option => option.textContent?.trim());
    expect(options).toContain('ar.edu.utn.dijkstra.BasicDijkstraTest');
    expect(options).not.toContain('ar.edu.utn.visible.PublicTest');
    http.verify();
  });

  it('switches the cards to typed names when the template has no private test class', async () => {
    await loadProfiles();
    store.addCard('class', 'Uno');
    fixture.detectChanges();

    expect(host.querySelector('app-class-methods-selector select')).toBeNull();
    expect(host.textContent).toContain(
      'La plantilla no tiene clases de test privadas (tests/src/test/java); escribí los nombres a mano.',
    );
  });

  it('shows the unsupported warning and locks editing when the suites cannot be cards', async () => {
    await loadProfiles();

    store.applyGradingYaml(
      [
        'schemaVersion: 1',
        'profile: java21-junit',
        'suites:',
        '  - scoring: proportional',
        '    select:',
        '      classes:',
        '        - a.B',
        '        - a.C',
        '',
      ].join('\n'),
    );
    fixture.detectChanges();

    const callout = host.querySelector('generic-callout[tone="warning"]');
    expect(callout?.textContent).toContain(
      'Este grading.yml tiene pruebas que el formulario no puede editar',
    );
    expect(callout?.textContent).toContain(
      'Editalo desde el archivo tests/grading.yml; el formulario no lo va a sobrescribir.',
    );
    expect(host.querySelector<HTMLButtonElement>('[data-testid="add-card"] button')?.disabled).toBe(
      true,
    );
    expect(host.querySelector('generic-dropdown')).toBeNull();
    expect(host.querySelector('app-test-totals')).toBeNull();
    expect(host.textContent).not.toContain('Todavía no hay pruebas');
  });

  describe('Sandbox validation (HU-8.3-T9)', () => {
    const SANDBOX_422 = {
      code: 'SANDBOX_INVALID_GRADING_CONFIG',
      detail: 'server detail that must never be shown',
      params: { errorCount: 5 },
      errors: [
        { field: 'schemaVersion', code: 'VALIDATION_INVALID_VALUE', params: { rule: 'REQUIRED' } },
        {
          field: 'suites[1].select.classes',
          code: 'VALIDATION_INVALID_VALUE',
          params: { rule: 'OVERLAP', otherSuiteIndex: 0 },
        },
        {
          field: 'suites',
          code: 'VALIDATION_INVALID_VALUE',
          params: { rule: 'POINTS_SUM', expected: 100, actual: 90 },
        },
      ],
    };

    async function validateWith422(): Promise<void> {
      await loadProfiles();
      store.addCard('class', 'Uno');
      store.addCard('class', 'Dos');
      // Both select the same class, so the overlap has no local error hiding it.
      for (const card of store.cards()) {
        store.updateCard(card.uid, { className: 'ar.edu.utn.SharedTest', points: 50 });
      }
      store.resetValidation('yaml-1');
      fixture.detectChanges();

      host.querySelector<HTMLButtonElement>('[data-testid="validate"] button')?.click();
      http
        .expectOne(request => request.url.endsWith('/grading/config/validate'))
        .flush(SANDBOX_422, { status: 422, statusText: 'Unprocessable Entity' });
      fixture.detectChanges();
    }

    const cards = (): HTMLElement[] => Array.from(host.querySelectorAll('app-test-card'));

    it('shows the overlap on the right card and filters redundant POINTS_SUM under totals-server-errors', async () => {
      await validateWith422();

      expect(host.querySelector('[data-testid="totals-server-errors"]')?.textContent?.trim()).toBe(
        '',
      );
      expect(cards()[0].textContent).not.toContain('Se solapa');
      expect(cards()[1].textContent).toContain('Se solapa con la prueba 1');
      expect(host.querySelector('[data-testid="totals-overlaps"]')?.textContent).toContain(
        'Solapamientos: 1',
      );
    });

    it('lists the general errors above the tests and says how many more there are', async () => {
      await validateWith422();

      const general = host.querySelector('[data-testid="general-server-errors"]');
      expect(general?.textContent).toContain('schemaVersion');
      expect(general?.textContent).toContain('Este campo es obligatorio.');
      expect(general?.textContent).toContain('Hay 2 errores más que el Sandbox no detalló.');
      expect(host.textContent).not.toContain('server detail');
    });

    it('shows a visibility error under the control and stores the new choice, clearing it', async () => {
      await loadProfiles();
      store.addCard('class', 'Uno');
      store.updateCard(store.cards()[0].uid, { className: 'ar.edu.utn.FooTest', points: 100 });
      store.resetValidation('yaml-1');
      fixture.detectChanges();
      host.querySelector<HTMLButtonElement>('[data-testid="validate"] button')?.click();
      http
        .expectOne(request => request.url.endsWith('/grading/config/validate'))
        .flush(
          {
            code: 'SANDBOX_INVALID_GRADING_CONFIG',
            params: { errorCount: 1 },
            errors: [
              {
                field: 'suites[0].visibility',
                code: 'VALIDATION_INVALID_VALUE',
                params: { rule: 'UNKNOWN_VISIBILITY', allowed: ['tests', 'status', 'score'] },
              },
            ],
          },
          { status: 422, statusText: 'Unprocessable Entity' },
        );
      fixture.detectChanges();

      const selector = (): Element | null => cards()[0].querySelector('app-visibility-selector');
      expect(selector()?.querySelector('.tpi-err')?.textContent).toContain(
        'Visibilidad no válida. Opciones: tests, status, score.',
      );

      selector()?.querySelector<HTMLInputElement>('input[type="radio"][value="score"]')?.click();
      fixture.detectChanges();

      expect(store.cards()[0].visibility).toBe('score');
      expect(selector()?.querySelector('.tpi-err')).toBeNull();
    });

    it('clears the overlap of a card when its class is edited', async () => {
      await validateWith422();
      const classInput = cards()[1].querySelector<HTMLInputElement>(
        'app-class-methods-selector generic-input input',
      );
      if (!classInput) {
        throw new Error('class input not rendered');
      }

      classInput.value = 'ar.edu.utn.OtherTest';
      classInput.dispatchEvent(new Event('input'));
      fixture.detectChanges();

      expect(cards()[1].textContent).not.toContain('Se solapa');
      expect(store.cards()[1].className).toBe('ar.edu.utn.OtherTest');
      expect(host.querySelector('[data-testid="general-server-errors"]')?.textContent).toContain(
        'schemaVersion',
      );
    });
  });
});

describe('TestCardsSectionComponent when the language changes', () => {
  it('rewrites why a card cannot be added in the new language', async () => {
    TestBed.configureTestingModule({
      imports: [TestCardsSectionComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideLangTaggedI18n()],
    });
    const fixture = TestBed.createComponent(TestCardsSectionComponent);
    fixture.detectChanges();

    await TestBed.inject(I18nPort).setLang('en');
    fixture.detectChanges();

    expect(fixture.componentInstance.addDisabledReason()).toBe(
      '[en] Elegí un perfil de ejecución para agregar pruebas.',
    );
  });
});
