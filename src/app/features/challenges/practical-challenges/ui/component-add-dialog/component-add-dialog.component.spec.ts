import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';

import {
  FakeComponentAddStore,
  fakeComponentAddStore,
  provideFakeComponentAddStore,
} from '../../data-access/component-add-testing';
import { ComponentAddIntent, ComponentAddTechnology } from '../../data-access/component-add.models';
import { WebStackOption } from '../../data-access/technology-selection.models';
import { NO_STACK_VALUE } from '../web-stack-selector/web-stack-selector.component';

import { ComponentAddDialogComponent } from './component-add-dialog.component';

const TECHNOLOGIES: readonly ComponentAddTechnology[] = [
  { id: 'java', name: 'Java', functions: ['BACKEND'], available: true, reason: null },
  { id: 'csharp', name: 'C#', functions: ['BACKEND'], available: false, reason: 'En preparación.' },
  { id: 'angular', name: 'Angular', functions: ['FRONTEND'], available: true, reason: null },
];

/** The two backends the platform offers here, each with the persistence its stack already names. */
const SPRING: WebStackOption = {
  id: 'java-spring-boot-h2',
  technologyId: 'java',
  technology: 'Java',
  framework: 'spring-boot',
  persistence: 'jpa_h2',
  available: true,
  reasonCode: null,
};

const ASPNET: WebStackOption = {
  id: 'csharp-aspnet-core-sqlite',
  technologyId: 'csharp',
  technology: 'C#',
  framework: 'aspnet-core',
  persistence: 'efcore_sqlite',
  available: true,
  reasonCode: null,
};

describe('ComponentAddDialogComponent', () => {
  let fixture: ComponentFixture<ComponentAddDialogComponent>;
  let store: FakeComponentAddStore;
  let intents: ComponentAddIntent[];
  let closed: number;
  const root = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const text = (): string => root().textContent ?? '';
  const inputs = (): HTMLInputElement[] =>
    [...root().querySelectorAll('input[type="text"], input:not([type])')] as HTMLInputElement[];
  /** Radios of the shared stack selector, in reading order: the card that clears the choice first. */
  const stackRadios = (): HTMLInputElement[] => [
    ...root().querySelectorAll<HTMLInputElement>('app-web-stack-selector input[type="radio"]'),
  ];
  const stackOf = (id: string): HTMLInputElement => {
    const found = stackRadios().find(radio => radio.value === id);
    if (!found) throw new Error(`no stack "${id}"`);
    return found;
  };
  const exampleBox = (): HTMLInputElement => {
    const found = root().querySelector<HTMLInputElement>('generic-checkbox input');
    if (!found) throw new Error('no example endpoints checkbox');
    return found;
  };
  const set = (name: string, value: unknown): void => {
    fixture.componentRef.setInput(name, value);
    fixture.detectChanges();
  };
  const button = (label: string): HTMLButtonElement => {
    const found = [...root().querySelectorAll('button')].find(candidate =>
      candidate.textContent?.includes(label),
    );
    if (!found) throw new Error(`no button "${label}"`);
    return found;
  };
  const type = (input: HTMLInputElement, value: string): void => {
    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };

  beforeEach(() => {
    intents = [];
    closed = 0;
    TestBed.configureTestingModule({
      providers: [provideSpanishI18n(), provideFakeComponentAddStore()],
    });
    fixture = TestBed.createComponent(ComponentAddDialogComponent);
    store = fakeComponentAddStore();
    fixture.componentInstance.add.subscribe(intent => intents.push(intent));
    fixture.componentInstance.closed.subscribe(() => closed++);
    fixture.componentRef.setInput('technologies', TECHNOLOGIES);
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
  });

  it('offers the catalog technologies of the chosen function and names the unavailable ones', () => {
    const options = [...root().querySelectorAll('option')].map(option =>
      option.textContent?.trim(),
    );
    expect(options).toEqual(['Java', 'C# (no disponible)']);
    expect(text()).toContain('C#: En preparación.');
    expect(text()).toContain('Backend');
    expect(text()).toContain('Frontend');
  });

  it('suggests an id and a root and emits only the intent', () => {
    expect(inputs().map(input => input.value)).toEqual(['java-backend', 'api', '']);

    button('Agregar').click();

    expect(intents).toEqual([
      { technologyId: 'java', function: 'BACKEND', name: 'java-backend', rootPath: 'api' },
    ]);
  });

  it('switches to the frontend function with its own technologies and defaults', () => {
    const frontend = [...root().querySelectorAll<HTMLInputElement>('input[type="radio"]')].find(
      radio => radio.value === 'FRONTEND',
    );
    frontend?.click();
    fixture.detectChanges();

    expect(inputs().map(input => input.value)).toEqual(['angular-frontend', 'web', '']);
    button('Agregar').click();
    expect(intents[0]).toEqual({
      technologyId: 'angular',
      function: 'FRONTEND',
      name: 'angular-frontend',
      rootPath: 'web',
    });
  });

  it('offers the web stacks of the platform, each naming the persistence it already carries', () => {
    store.stackOptions.set([SPRING, ASPNET]);
    fixture.detectChanges();

    const cards = stackRadios().map(radio => radio.closest('label'));
    // C# cannot be created right now, so its framework is not offered yet.
    expect(stackRadios().map(radio => radio.value)).toEqual([NO_STACK_VALUE, SPRING.id]);
    expect(cards[1]?.textContent).toContain('Spring Boot');
    // The dialog draws the compact row: the framework already names the language.
    expect(cards[1]?.textContent).toContain('JPA + H2 en memoria');
    expect(cards[1]?.textContent).not.toContain('Java ·');
    expect(text()).toContain('Quiero endpoints de ejemplo');
  });

  it('asks for the framework before the technology, at the compact size, and hides it for a frontend', () => {
    store.stackOptions.set([SPRING, ASPNET]);
    fixture.detectChanges();

    const functions = root().querySelector('generic-option-cards');
    const framework = root().querySelector('app-web-stack-selector');
    const technology = root().querySelector('generic-select');
    if (!functions || !framework || !technology) throw new Error('missing block');

    // Function → framework → technology: the framework is chosen first and the technology
    // follows it, still visible, reflecting the choice.
    expect(
      functions.compareDocumentPosition(framework) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      framework.compareDocumentPosition(technology) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(framework.querySelector('section')?.classList.contains('sm')).toBe(true);

    const frontend = [...root().querySelectorAll<HTMLInputElement>('input[type="radio"]')].find(
      radio => radio.value === 'FRONTEND',
    );
    frontend?.click();
    fixture.detectChanges();

    expect(root().querySelector('app-web-stack-selector')).toBeNull();
    expect(root().querySelector('generic-select')).not.toBeNull();
  });

  it('selects the technology a chosen framework is written in', () => {
    set('technologies', [
      { id: 'java', name: 'Java', functions: ['BACKEND'], available: true, reason: null },
      { id: 'csharp', name: 'C#', functions: ['BACKEND'], available: true, reason: null },
    ]);
    store.stackOptions.set([SPRING, ASPNET]);
    fixture.detectChanges();

    stackOf(ASPNET.id).click();
    fixture.detectChanges();

    const select = root().querySelector<HTMLSelectElement>('generic-select select');
    if (!select) throw new Error('no technology select');
    expect(select.value).toBe('csharp');
    expect(text()).toContain('ASP.NET Core');

    button('Agregar').click();
    expect(intents).toEqual([
      {
        technologyId: 'csharp',
        function: 'BACKEND',
        name: 'csharp-backend',
        rootPath: 'api',
        stackId: ASPNET.id,
      },
    ]);
  });

  it('leaves the technology free when no specific stack is chosen', () => {
    set('technologies', [
      { id: 'java', name: 'Java', functions: ['BACKEND'], available: true, reason: null },
      { id: 'csharp', name: 'C#', functions: ['BACKEND'], available: true, reason: null },
    ]);
    store.stackOptions.set([SPRING, ASPNET]);
    fixture.detectChanges();
    stackOf(ASPNET.id).click();
    fixture.detectChanges();

    stackOf(NO_STACK_VALUE).click();
    fixture.detectChanges();

    const select = root().querySelector<HTMLSelectElement>('generic-select select');
    if (!select) throw new Error('no technology select');
    expect(select.value).toBe('csharp');

    button('Agregar').click();
    expect(intents[0]).toEqual({
      technologyId: 'csharp',
      function: 'BACKEND',
      name: 'csharp-backend',
      rootPath: 'api',
    });
    expect('stackId' in (intents[0] ?? {})).toBe(false);
  });

  it('sends the chosen stack and the example endpoints flag with the intent', () => {
    store.stackOptions.set([SPRING]);
    fixture.detectChanges();
    stackOf(SPRING.id).click();
    exampleBox().click();
    fixture.detectChanges();

    button('Agregar').click();

    expect(intents).toEqual([
      {
        technologyId: 'java',
        function: 'BACKEND',
        name: 'java-backend',
        rootPath: 'api',
        stackId: SPRING.id,
        includeExamples: true,
      },
    ]);
  });

  it('sends the same intent it sent before when no stack is chosen and no examples are asked', () => {
    store.stackOptions.set([SPRING]);
    fixture.detectChanges();

    button('Agregar').click();

    expect(intents).toEqual([
      { technologyId: 'java', function: 'BACKEND', name: 'java-backend', rootPath: 'api' },
    ]);
    expect('stackId' in (intents[0] ?? {})).toBe(false);
    expect('includeExamples' in (intents[0] ?? {})).toBe(false);
  });

  it('drops a stack the chosen technology no longer backs, as creation does', () => {
    set('technologies', [
      { id: 'java', name: 'Java', functions: ['BACKEND'], available: true, reason: null },
      { id: 'csharp', name: 'C#', functions: ['BACKEND'], available: true, reason: null },
    ]);
    store.stackOptions.set([SPRING, ASPNET]);
    fixture.detectChanges();
    stackOf(SPRING.id).click();
    fixture.detectChanges();

    const select = root().querySelector<HTMLSelectElement>('generic-select select');
    if (!select) throw new Error('no technology select');
    select.value = 'csharp';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    // Every framework the platform can create right now stays offered; the one that no longer
    // backs the chosen technology is simply no longer selected.
    expect(stackRadios().map(radio => radio.value)).toEqual([NO_STACK_VALUE, SPRING.id, ASPNET.id]);
    button('Agregar').click();
    expect(intents[0]).toEqual({
      technologyId: 'csharp',
      function: 'BACKEND',
      name: 'csharp-backend',
      rootPath: 'api',
    });
    expect('stackId' in (intents[0] ?? {})).toBe(false);
  });

  it('reads the stack catalog when it opens, and only then', () => {
    store.stackReads = 0;
    const closed = TestBed.createComponent(ComponentAddDialogComponent);
    closed.componentRef.setInput('technologies', TECHNOLOGIES);
    closed.componentRef.setInput('open', false);
    closed.detectChanges();
    expect(store.stackReads).toBe(0);

    closed.componentRef.setInput('open', true);
    closed.detectChanges();
    expect(store.stackReads).toBe(1);
  });

  it('suggests ids and roots that never overwrite an existing component', () => {
    set('existingComponents', [{ id: 'java-backend', rootPath: 'api' }]);

    expect(inputs().map(input => input.value)).toEqual(['java-backend-2', 'api-2', '']);
  });

  it('keeps the typed id and root when the components are reloaded as equal values', () => {
    set('existingComponents', [{ id: 'billing', rootPath: 'services/billing' }]);
    type(inputs()[0], 'reports-api');
    type(inputs()[1], 'services/reports');

    set('existingComponents', [{ id: 'billing', rootPath: 'services/billing' }]);

    expect(inputs().map(input => input.value)).toEqual(['reports-api', 'services/reports', '']);
  });

  it('keeps what the author typed when other components really change, and refreshes untouched defaults', () => {
    set('existingComponents', [{ id: 'billing', rootPath: 'services/billing' }]);
    type(inputs()[0], 'reports-api');

    set('existingComponents', [
      { id: 'billing', rootPath: 'services/billing' },
      { id: 'java-backend', rootPath: 'api' },
    ]);

    expect(inputs()[0].value).toBe('reports-api');
    expect(inputs()[1].value).toBe('api-2');
  });

  it('suggests again after the function changes or the dialog reopens', () => {
    type(inputs()[0], 'reports-api');
    set('open', false);
    set('open', true);

    expect(inputs().map(input => input.value)).toEqual(['java-backend', 'api', '']);
  });

  it('blocks a duplicate id and a root that nests an existing one, and sends nothing', () => {
    set('existingComponents', [{ id: 'java-backend', rootPath: 'api' }]);
    type(inputs()[0], 'java-backend');
    type(inputs()[1], 'api/v2');

    button('Agregar').click();
    fixture.detectChanges();

    expect(intents).toEqual([]);
    expect(text()).toContain('Ya existe un componente con este identificador');
    expect(text()).toContain('Otro componente ya usa esta carpeta');
  });

  it('rejects malformed ids and absolute or parent paths', () => {
    type(inputs()[0], 'Bad Name');
    type(inputs()[1], '../escape');
    button('Agregar').click();
    fixture.detectChanges();

    expect(intents).toEqual([]);
    expect(text()).toContain('Usá solo minúsculas');
    expect(text()).toContain('sin “..”');
    expect(inputs()[0].getAttribute('aria-invalid')).toBe('true');
  });

  it('shows the conflicts the owner of the composition reports, next to their field', () => {
    set('diagnostics', [
      { code: 'COMPONENT_ID_CONFLICT', field: 'name' },
      { code: 'SOMETHING_NEW', field: null },
    ]);

    expect(text()).toContain('Ya existe un componente con este identificador');
    expect(text()).toContain('No se pudo agregar el componente con estos datos');
    expect(text()).not.toContain('SOMETHING_NEW');
  });

  it('shows a rejected readable name next to its field instead of the generic text', () => {
    set('diagnostics', [{ code: 'DISPLAY_NAME_INVALID', field: 'displayName' }]);

    expect(text()).toContain(
      'El nombre visible no puede contener saltos de línea, tabulaciones ni otros caracteres de control.',
    );
    expect(text()).not.toContain('No se pudo agregar el componente con estos datos');
  });

  it('tells the owner a field changed so stale diagnostics can be cleared', () => {
    let edits = 0;
    fixture.componentInstance.edited.subscribe(() => edits++);
    type(inputs()[0], 'java-api');
    expect(edits).toBe(1);
  });

  it('cannot add anything while the capability is unavailable, and says why', () => {
    set('unavailableReason', 'La edición de la composición está bloqueada.');

    expect(text()).toContain('La edición de la composición está bloqueada.');
    expect(button('Agregar').disabled).toBe(true);
    expect(inputs().every(input => input.disabled)).toBe(true);
    expect(intents).toEqual([]);
  });

  it('says there is nothing to add when no technology is available', () => {
    set('technologies', [TECHNOLOGIES[1]]);

    expect(text()).toContain('no hay tecnologías disponibles');
    expect(button('Agregar').disabled).toBe(true);
  });

  it('cannot be edited, sent or dismissed while the intent is being resolved', () => {
    set('busy', true);

    expect(button('Agregando').disabled).toBe(true);
    expect(button('Cancelar').disabled).toBe(true);
    expect(root().querySelector('[aria-label="Cerrar"]')).toBeNull();
  });

  it('cancels with the button and with Escape without emitting an intent', () => {
    button('Cancelar').click();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));

    expect(closed).toBe(2);
    expect(intents).toEqual([]);
  });

  it('moves the focus into the dialog on open and gives it back to the trigger on close', async () => {
    const trigger = document.createElement('button');
    document.body.append(trigger);
    set('open', false);
    trigger.focus();

    set('open', true);
    await fixture.whenStable();
    expect(document.activeElement).not.toBe(trigger);
    expect(root().contains(document.activeElement)).toBe(true);

    set('open', false);
    await fixture.whenStable();
    expect(document.activeElement).toBe(trigger);
    trigger.remove();
  });

  describe('display name', () => {
    it('is optional, labelled and hinted, and an empty one is left out of the intent', () => {
      const field = inputs()[2];
      expect(field.closest('generic-input')?.querySelector('label')?.textContent).toContain(
        'Nombre visible',
      );
      expect(field.getAttribute('maxlength')).toBe('60');
      expect(text()).toContain('Hasta 60 caracteres');

      type(field, '   ');
      button('Agregar').click();

      expect(intents.length).toBe(1);
      expect('displayName' in intents[0]).toBe(false);
    });

    it('emits the trimmed name when the author wrote one', () => {
      type(inputs()[2], '  API de alumnos  ');
      button('Agregar').click();

      expect(intents).toEqual([
        {
          technologyId: 'java',
          function: 'BACKEND',
          name: 'java-backend',
          rootPath: 'api',
          displayName: 'API de alumnos',
        },
      ]);
    });

    it('blocks a name over the limit and one with control characters, and sends nothing', () => {
      type(inputs()[2], 'x'.repeat(61));
      button('Agregar').click();
      fixture.detectChanges();
      expect(intents).toEqual([]);
      expect(text()).toContain('como máximo 60 caracteres');
      expect(inputs()[2].getAttribute('aria-invalid')).toBe('true');

      type(inputs()[2], 'API\talumnos');
      button('Agregar').click();
      fixture.detectChanges();
      expect(intents).toEqual([]);
      expect(text()).toContain('caracteres de control');
    });

    it('starts empty again when the dialog reopens', () => {
      type(inputs()[2], 'Servicio de notas');
      set('open', false);
      set('open', true);

      expect(inputs()[2].value).toBe('');
    });
  });
});
