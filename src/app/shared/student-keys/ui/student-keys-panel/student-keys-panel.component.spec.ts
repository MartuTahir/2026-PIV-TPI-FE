import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';

import {
  GenericOptionCards,
  GenericRadioGroup,
  GenericTooltip,
  GenericViewToggle,
} from '@2026-p4-fe/ui';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { StudentKeysPanelComponent } from './student-keys-panel.component';
import type {
  StudentKeysModelView,
  StudentKeysPanelView,
  StudentKeysProviderView,
} from './student-keys-panel.types';

function provider(overrides: Partial<StudentKeysProviderView> = {}): StudentKeysProviderView {
  return {
    id: 'openai',
    label: 'OpenAI',
    auth: 'apiKey',
    enabled: true,
    modelsTotal: 2,
    modelsEnabled: 1,
    ...overrides,
  };
}

function model(overrides: Partial<StudentKeysModelView> = {}): StudentKeysModelView {
  return {
    deploymentId: 'd-openai-1',
    modelId: 'gpt-4.1',
    enabled: true,
    retentionClass: 'FORCED_NO_STORE',
    accepted: true,
    needsAcceptance: false,
    probeMode: 'MODELS',
    position: null,
    lastEnabled: false,
    ...overrides,
  };
}

function panelView(overrides: Partial<StudentKeysPanelView> = {}): StudentKeysPanelView {
  return {
    role: 'admin',
    main: 'on',
    notice: null,
    fallback: null,
    providers: [provider()],
    selectedProvider: 'openai',
    models: [model()],
    busy: false,
    error: null,
    addError: null,
    ...overrides,
  };
}

describe('StudentKeysPanelComponent', () => {
  let fixture: ComponentFixture<StudentKeysPanelComponent>;
  let host: HTMLElement;

  function render(view: StudentKeysPanelView): void {
    fixture = TestBed.createComponent(StudentKeysPanelComponent);
    host = fixture.nativeElement as HTMLElement;
    fixture.componentRef.setInput('view', view);
    fixture.detectChanges();
  }

  function update(view: StudentKeysPanelView): void {
    fixture.componentRef.setInput('view', view);
    fixture.detectChanges();
  }

  function buttons(label: string): HTMLButtonElement[] {
    return Array.from(host.querySelectorAll<HTMLButtonElement>('button')).filter(button =>
      (button.textContent ?? '').includes(label),
    );
  }

  function button(label: string): HTMLButtonElement {
    const found = buttons(label)[0];
    if (!found) throw new Error(`No button "${label}"`);
    return found;
  }

  function switchInputs(scope = ''): HTMLInputElement[] {
    return Array.from(
      host.querySelectorAll<HTMLInputElement>(`${scope} generic-switch input[role="switch"]`),
    );
  }

  function typeIn(input: HTMLInputElement, value: string): void {
    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  beforeEach((): void => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [StudentKeysPanelComponent],
      providers: [provideSpanishI18n(), provideRouter([])],
    });
  });

  it('P1: admin on shows the providers and the models of the selected one', () => {
    render(panelView({ providers: [provider(), provider({ id: 'gemini', label: 'Gemini' })] }));

    expect(host.textContent).toContain('Proveedores');
    expect(host.textContent).toContain('OpenAI');
    expect(host.textContent).toContain('Modelos de OpenAI');
    expect(host.textContent).toContain('gpt-4.1');
    expect(fixture.debugElement.query(By.directive(GenericOptionCards))).not.toBeNull();
  });

  it('P2: off hides the configuration and shows the off notice', () => {
    render(panelView({ main: 'off', notice: 'off' }));

    expect(host.textContent).toContain('Las keys de alumnos están apagadas para la organización');
    expect(fixture.debugElement.query(By.directive(GenericOptionCards))).toBeNull();
    expect(host.querySelector('generic-table')).toBeNull();
  });

  it('P3: lockedByAgent disables the main switch and links only for the admin', () => {
    render(panelView({ main: 'lockedByAgent', notice: 'agentOff' }));

    expect(switchInputs()[0].disabled).toBe(true);
    expect(host.querySelector('a[href="/admin/llm/models"]')).not.toBeNull();

    render(
      panelView({ role: 'teacher', main: 'lockedByAgent', notice: 'agentOff', fallback: null }),
    );
    expect(host.querySelector('a[href="/admin/llm/models"]')).toBeNull();
    expect(host.textContent).toContain('Lo prende el administrador de la organización');
  });

  it('P4: lockedByOrg is the teacher notice when the organization turned keys off', () => {
    render(panelView({ role: 'teacher', main: 'lockedByOrg', notice: 'orgOff' }));

    expect(host.textContent).toContain('La organización tiene apagadas las keys de alumnos');
    expect(switchInputs()[0].disabled).toBe(true);
  });

  it('P5: the fallback appears only for a teacher with the course on', () => {
    render(panelView({ fallback: null }));
    expect(host.textContent).not.toContain('Si la key del alumno no sirve');

    render(panelView({ role: 'teacher', fallback: 'STUDENT_THEN_SYSTEM' }));
    expect(host.textContent).toContain('Si la key del alumno no sirve');
    expect(fixture.debugElement.query(By.directive(GenericRadioGroup))).not.toBeNull();
  });

  it('P6: STUDENT_ONLY shows the warning under the fallback', () => {
    render(panelView({ role: 'teacher', fallback: 'STUDENT_ONLY' }));

    expect(host.textContent).toContain('En este modo, si la key del alumno falla, no hay IA.');
  });

  it('P7: the "enabled only" filter hides disabled providers', () => {
    render(
      panelView({
        providers: [provider(), provider({ id: 'gemini', label: 'Gemini', enabled: false })],
      }),
    );
    expect(host.textContent).toContain('Gemini');

    button('Solo habilitados').click();
    fixture.detectChanges();

    expect(host.textContent).not.toContain('Gemini');
    expect(host.textContent).toContain('OpenAI');
  });

  it('P8: picking a provider emits providerSelected', () => {
    const emitted: string[] = [];
    render(panelView({ providers: [provider(), provider({ id: 'gemini', label: 'Gemini' })] }));
    fixture.componentInstance.providerSelected.subscribe(value => emitted.push(value));

    const cards = fixture.debugElement.query(By.directive(GenericOptionCards))
      .componentInstance as GenericOptionCards;
    cards.value.set('gemini');
    fixture.detectChanges();

    expect(emitted).toEqual(['gemini']);
  });

  it('P9: the provider switch emits the new state', () => {
    const emitted: { provider: string; enabled: boolean }[] = [];
    render(panelView({ providers: [provider({ enabled: false, modelsEnabled: 0 })] }));
    fixture.componentInstance.providerToggled.subscribe(value => emitted.push(value));

    const input = host.querySelector<HTMLInputElement>(
      'generic-section-card generic-switch input[role="switch"]',
    );
    input!.click();
    fixture.detectChanges();

    expect(emitted).toEqual([{ provider: 'openai', enabled: true }]);
  });

  it('P10: list and cards show the same data, and the view is remembered', () => {
    render(panelView({ providers: [provider()], models: [model()] }));
    expect(host.querySelector('generic-table')).not.toBeNull();
    expect(host.textContent).toContain('Detalles');

    const toggle = fixture.debugElement.query(By.directive(GenericViewToggle))
      .componentInstance as GenericViewToggle;
    toggle.mode.set('cards');
    fixture.detectChanges();

    expect(host.querySelectorAll('ul.cards > li').length).toBe(1);
    expect(host.textContent).toContain('gpt-4.1');
    expect(localStorage.getItem('tpi.view.student-keys.admin')).toBe('cards');

    fixture.destroy();
    render(panelView({ providers: [provider()], models: [model()] }));
    expect(host.querySelectorAll('ul.cards > li').length).toBe(1);
  });

  it('P11: search filters the models and "clear search" brings them back', () => {
    render(panelView({ models: [model(), model({ deploymentId: 'd2', modelId: 'gemini-pro' })] }));

    typeIn(host.querySelector<HTMLInputElement>('generic-search-field input')!, 'zzz');
    expect(host.textContent).toContain('Ningún modelo coincide con "zzz"');

    button('Limpiar búsqueda').click();
    fixture.detectChanges();

    expect(host.textContent).toContain('gpt-4.1');
    expect(host.textContent).toContain('gemini-pro');
  });

  it('P12: a model that needs acceptance has its switch blocked, with the reason', () => {
    render(
      panelView({
        models: [
          model({
            retentionClass: 'OWNER_VISIBLE_POSSIBLE',
            accepted: false,
            needsAcceptance: true,
          }),
        ],
      }),
    );

    const rowSwitch = host.querySelector<HTMLInputElement>(
      'generic-table generic-switch input[role="switch"]',
    );
    expect(rowSwitch!.disabled).toBe(true);
    const tooltip = fixture.debugElement
      .queryAll(By.directive(GenericTooltip))
      .map(debug => (debug.componentInstance as GenericTooltip).text())
      .find(text => text.includes('Aceptá la retención'));
    expect(tooltip).toBeDefined();
  });

  it('P13: the last enabled model of the course cannot be turned off', () => {
    render(
      panelView({
        role: 'teacher',
        fallback: 'STUDENT_THEN_SYSTEM',
        models: [model({ lastEnabled: true, position: 1 })],
      }),
    );

    const rowSwitch = host.querySelector<HTMLInputElement>(
      'generic-table generic-switch input[role="switch"]',
    );
    expect(rowSwitch!.disabled).toBe(true);
    const tooltip = fixture.debugElement
      .queryAll(By.directive(GenericTooltip))
      .map(debug => (debug.componentInstance as GenericTooltip).text())
      .find(text => text.includes('Dejá al menos un modelo'));
    expect(tooltip).toBeDefined();
  });

  it('P14: a teacher moves a model up or down; the admin has no reorder controls', () => {
    const emitted: { deploymentId: string; direction: number }[] = [];
    render(
      panelView({
        role: 'teacher',
        fallback: 'STUDENT_THEN_SYSTEM',
        models: [
          model({ deploymentId: 'd1', modelId: 'first', position: 1 }),
          model({ deploymentId: 'd2', modelId: 'second', position: 2 }),
        ],
      }),
    );
    fixture.componentInstance.modelMoved.subscribe(value => emitted.push(value));

    host.querySelector<HTMLButtonElement>('button[aria-label="Subir second"]')!.click();
    fixture.detectChanges();

    expect(emitted).toEqual([{ deploymentId: 'd2', direction: -1 }]);

    render(panelView({ models: [model()] }));
    expect(host.querySelector('button[aria-label^="Subir"]')).toBeNull();
  });

  it('P15: the detail drawer edits acceptance and probe as admin, and reads only as teacher', () => {
    const accepted: { deploymentId: string; accepted: boolean }[] = [];
    const probes: { deploymentId: string; probeMode: string }[] = [];
    render(
      panelView({
        models: [
          model({
            retentionClass: 'OWNER_VISIBLE_POSSIBLE',
            accepted: false,
            probeMode: 'MODELS',
          }),
        ],
      }),
    );
    fixture.componentInstance.acceptanceChanged.subscribe(value => accepted.push(value));
    fixture.componentInstance.probeChanged.subscribe(value => probes.push(value));

    button('Detalles').click();
    fixture.detectChanges();

    expect(host.textContent).toContain('Retención del proveedor');
    expect(host.querySelector('generic-drawer generic-checkbox')).not.toBeNull();

    host.querySelector<HTMLInputElement>('generic-drawer generic-checkbox input')!.click();
    fixture.detectChanges();
    expect(accepted).toEqual([{ deploymentId: 'd-openai-1', accepted: true }]);

    const chat = Array.from(
      host.querySelectorAll<HTMLInputElement>('generic-drawer generic-radio-group input'),
    ).find(input => input.value === 'CHAT_1_TOKEN');
    chat!.click();
    fixture.detectChanges();
    expect(probes).toEqual([{ deploymentId: 'd-openai-1', probeMode: 'CHAT_1_TOKEN' }]);

    fixture.destroy();
    render(
      panelView({
        role: 'teacher',
        fallback: 'STUDENT_THEN_SYSTEM',
        models: [
          model({
            retentionClass: 'OWNER_VISIBLE_POSSIBLE',
            accepted: true,
            probeMode: null,
            position: 1,
          }),
        ],
      }),
    );
    button('Detalles').click();
    fixture.detectChanges();
    expect(host.textContent).toContain('La aceptó el administrador de la organización');
    expect(host.querySelector('generic-drawer generic-checkbox')).toBeNull();
    expect(host.querySelector('generic-drawer generic-radio-group')).toBeNull();
  });

  it('P16: adding a Codex model validates locally, detects duplicates and shows the server error', () => {
    const added: string[] = [];
    render(
      panelView({
        providers: [
          provider({ id: 'chatgpt-codex', label: 'ChatGPT Codex', auth: 'chatgptAccount' }),
        ],
        selectedProvider: 'chatgpt-codex',
        models: [model({ deploymentId: 'codex-1', modelId: 'gpt-5.6-luna' })],
      }),
    );
    fixture.componentInstance.catalogAdd.subscribe(value => added.push(value));

    button('Agregar modelo').click();
    fixture.detectChanges();
    const input = host.querySelector<HTMLInputElement>('generic-drawer generic-input input')!;

    typeIn(input, 'bad id!');
    button('Agregar al catálogo').click();
    fixture.detectChanges();
    expect(host.textContent).toContain('El id no es válido');

    typeIn(input, 'gpt-5.6-luna');
    button('Agregar al catálogo').click();
    fixture.detectChanges();
    expect(host.textContent).toContain('ya está en el catálogo');

    typeIn(input, 'gpt-5.6-sol');
    button('Agregar al catálogo').click();
    fixture.detectChanges();
    expect(added).toEqual(['gpt-5.6-sol']);

    update(
      panelView({
        providers: [
          provider({ id: 'chatgpt-codex', label: 'ChatGPT Codex', auth: 'chatgptAccount' }),
        ],
        selectedProvider: 'chatgpt-codex',
        models: [model({ deploymentId: 'codex-1', modelId: 'gpt-5.6-luna' })],
        addError: 'El catálogo rechazó el pedido.',
      }),
    );
    expect(host.textContent).toContain('El catálogo rechazó el pedido.');
  });

  it('P17: removing a Codex model goes through the confirm modal', () => {
    const removed: string[] = [];
    render(
      panelView({
        providers: [
          provider({ id: 'chatgpt-codex', label: 'ChatGPT Codex', auth: 'chatgptAccount' }),
        ],
        selectedProvider: 'chatgpt-codex',
        models: [model({ deploymentId: 'codex-1', modelId: 'gpt-5.6-luna' })],
      }),
    );
    fixture.componentInstance.catalogRemove.subscribe(value => removed.push(value));

    button('Detalles').click();
    fixture.detectChanges();
    button('Quitar del catálogo').click();
    fixture.detectChanges();

    expect(host.querySelector('generic-confirm-modal')).not.toBeNull();
    expect(host.textContent).toContain('¿Quitar gpt-5.6-luna del catálogo?');

    const confirm = Array.from(
      host.querySelectorAll<HTMLButtonElement>('generic-confirm-modal button'),
    ).find(candidate => (candidate.textContent ?? '').trim() === 'Quitar');
    confirm!.click();
    fixture.detectChanges();

    expect(removed).toEqual(['codex-1']);
    expect(host.querySelector('generic-confirm-modal .overlay')).toBeNull();
  });

  it('P18: a failure shows the danger callout and retry emits', () => {
    let retried = 0;
    render(panelView({ error: 'No pudimos guardar los cambios.' }));
    fixture.componentInstance.retry.subscribe(() => (retried += 1));

    expect(host.textContent).toContain('No pudimos guardar los cambios.');
    button('Reintentar').click();

    expect(retried).toBe(1);
  });

  it('never shows the word BYOK', () => {
    render(
      panelView({
        providers: [provider(), provider({ id: 'chatgpt-codex', label: 'Codex' })],
        models: [model()],
      }),
    );

    expect(host.textContent).not.toContain('BYOK');
  });
});
