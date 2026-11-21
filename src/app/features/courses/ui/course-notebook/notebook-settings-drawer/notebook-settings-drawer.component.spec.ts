import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { By } from '@angular/platform-browser';

import { GenericConfirmModal, GenericDrawer, GenericSwitch } from '@2026-p4-fe/ui';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { NotebookProfile, NotebookProfileInput } from '../../../data-access/notebook.models';
import {
  NotebookProfileRestore,
  NotebookSettingsDrawerComponent,
  blankDraft,
  isBlank,
  draftFromProfile,
  profileInput,
} from './notebook-settings-drawer.component';

const saved: NotebookProfile = {
  displayName: 'Profe Ana',
  tone: 'encouraging',
  teachingStyle: 'examples',
  depth: 'advanced',
  answerLength: 'brief',
  instructions: 'Explicame con ejemplos de Java.',
  source: 'conversation',
  options: {
    tone: ['friendly', 'formal', 'encouraging', 'direct'],
    teachingStyle: ['step_by_step', 'examples', 'analogies', 'socratic'],
    depth: ['basic', 'intermediate', 'advanced'],
    answerLength: ['brief', 'normal'],
  },
  limits: { maxNameChars: 40, maxInstructionsChars: 500 },
};

describe('notebook settings drafts', () => {
  it('copies the saved profile, off in a conversation and fixed on in the default one', () => {
    expect(draftFromProfile(saved, true)).toEqual({
      displayName: 'Profe Ana',
      tone: 'encouraging',
      teachingStyle: 'examples',
      depth: 'advanced',
      answerLength: 'brief',
      instructions: 'Explicame con ejemplos de Java.',
      saveAsDefault: false,
    });
    expect(draftFromProfile(saved, false).saveAsDefault).toBe(true);
    // A conversation that inherits the default does not save over it unless the student says so.
    expect(draftFromProfile({ ...saved, source: 'default' }, true).saveAsDefault).toBe(false);
  });

  it('restarts from scratch: no name, no instructions, no option chosen, the switch as it was', () => {
    const current = draftFromProfile(saved, true);
    expect(blankDraft(current)).toEqual({
      displayName: '',
      tone: '',
      teachingStyle: '',
      depth: '',
      answerLength: '',
      instructions: '',
      saveAsDefault: false,
    });
    expect(blankDraft({ ...current, saveAsDefault: true }).saveAsDefault).toBe(true);
    expect(isBlank(blankDraft(current))).toBe(true);
    expect(isBlank(current)).toBe(false);
  });

  it('leaves out what is empty or not chosen, and asks for the default only when on', () => {
    const draft = { ...blankDraft(draftFromProfile(saved, true)), saveAsDefault: true };
    expect(profileInput(draft, true)).toEqual({ saveAsDefault: true });
    expect(profileInput(draft, false)).toEqual({});
    expect(profileInput({ ...draft, tone: 'formal' }, false)).toEqual({ tone: 'formal' });
  });
});

describe('NotebookSettingsDrawerComponent', () => {
  let fixture: ComponentFixture<NotebookSettingsDrawerComponent>;
  const body = (): HTMLElement => document.body;
  const text = (): string => (body().textContent ?? '').replace(/\s+/g, ' ');
  const buttonNamed = (name: string): HTMLButtonElement | undefined =>
    [...body().querySelectorAll<HTMLButtonElement>('button')].find(
      button => button.textContent?.trim() === name,
    );
  const pressed = (): string[] =>
    [...body().querySelectorAll<HTMLButtonElement>('button[aria-pressed="true"]')].map(
      button => button.textContent?.trim() ?? '',
    );
  const confirms = (): GenericConfirmModal[] =>
    fixture.debugElement
      .queryAll(By.directive(GenericConfirmModal))
      .map(item => item.componentInstance as GenericConfirmModal);

  function render(inputs: Record<string, unknown> = {}): void {
    fixture = TestBed.createComponent(NotebookSettingsDrawerComponent);
    const all = { profile: saved, inConversation: true, open: true, ...inputs };
    for (const [name, value] of Object.entries(all)) fixture.componentRef.setInput(name, value);
    fixture.detectChanges();
  }

  /** Through the model, as the page does with `[(open)]`: the input may already say `true`. */
  function setOpen(open: boolean): void {
    fixture.componentInstance.open.set(open);
    fixture.detectChanges();
  }

  function click(name: string): void {
    const button = buttonNamed(name);
    expect(button).toBeDefined();
    button!.click();
    fixture.detectChanges();
  }

  beforeEach(() =>
    TestBed.configureTestingModule({
      imports: [NotebookSettingsDrawerComponent],
      providers: [provideSpanishI18n()],
    }),
  );

  afterEach(() => fixture?.destroy());

  it('shows the two tabs, the options as same-width buttons and Cancelar/Guardar', () => {
    render();
    expect(text()).toContain('Configuración');
    expect(buttonNamed('Asistente')).toBeDefined();
    expect(buttonNamed('Key y modelo')).toBeDefined();
    expect(pressed()).toEqual(['Motivador', 'Con ejemplos', 'Avanzada', 'Breves']);
    expect(text()).toContain('Opcional. Cómo se presenta el asistente.');
    expect(buttonNamed('Cancelar')).toBeDefined();
    expect(buttonNamed('Guardar')).toBeDefined();
    expect(text().toLowerCase()).not.toContain('agente');
  });

  it('drops the draft on Cancelar, and opens again with what is saved', () => {
    render();
    click('Formal');
    expect(pressed()).toContain('Formal');
    click('Cancelar');
    expect(fixture.componentInstance.open()).toBe(false);
    setOpen(true);
    expect(pressed()).toContain('Motivador');
    expect(pressed()).not.toContain('Formal');
  });

  it('drops the draft when the drawer closes by its X, Esc or a click outside', () => {
    render();
    click('Directo');
    // The X, Esc and the backdrop all close the kit drawer through `openChange`.
    const drawer = fixture.debugElement.query(By.directive(GenericDrawer))
      .componentInstance as GenericDrawer;
    drawer.open.set(false);
    fixture.detectChanges();
    expect(fixture.componentInstance.open()).toBe(false);
    setOpen(true);
    expect(pressed()).toContain('Motivador');
  });

  it('sends only on Guardar, and closes without sending when nothing changed', () => {
    render();
    const sent: NotebookProfileInput[] = [];
    fixture.componentInstance.save.subscribe(input => sent.push(input));
    click('Guardar');
    expect(sent).toEqual([]);
    expect(fixture.componentInstance.open()).toBe(false);

    setOpen(true);
    click('Directo');
    click('Guardar');
    expect(sent).toEqual([
      {
        displayName: 'Profe Ana',
        tone: 'direct',
        teachingStyle: 'examples',
        depth: 'advanced',
        answerLength: 'brief',
        instructions: 'Explicame con ejemplos de Java.',
      },
    ]);
  });

  it('marks the chosen option, and leaves it unchosen when touched again', () => {
    render();
    const motivador = (): HTMLButtonElement => buttonNamed('Motivador')!;
    expect(motivador().getAttribute('aria-pressed')).toBe('true');
    // The kit marks a secondary button pressed only in bold: the chosen one is the primary.
    expect(motivador().className).toContain('tpi-btn-primary');
    expect(buttonNamed('Formal')!.className).toContain('tpi-btn-secondary');
    click('Motivador');
    expect(pressed()).not.toContain('Motivador');
    expect(motivador().className).toContain('tpi-btn-secondary');
  });

  it('asks before restarting from scratch, and drops what was saved only on Guardar', () => {
    render();
    const sent: NotebookProfileInput[] = [];
    const restored: NotebookProfileRestore[] = [];
    fixture.componentInstance.save.subscribe(input => sent.push(input));
    fixture.componentInstance.restore.subscribe(everywhere => restored.push(everywhere));
    click('Restablecer de cero');
    const [reset] = confirms();
    expect(reset.open()).toBe(true);
    expect(reset.title()).toBe('¿Restablecer de cero?');
    expect(reset.message()).toContain('Se borra lo propio de esta conversación.');
    reset.confirmed.emit();
    fixture.detectChanges();
    expect(pressed()).toEqual([]);
    expect(sent).toEqual([]);
    expect(restored).toEqual([]);
    // Nothing left to clear.
    expect(buttonNamed('Restablecer de cero')?.disabled).toBe(true);
    click('Guardar');
    // Not a blank profile saved: the conversation inherits the default again.
    expect(sent).toEqual([]);
    expect(restored).toEqual([{ everywhere: false, ownProfile: true }]);
  });

  it('tells a conversation that inherits that only "Usar en todas" goes back to the base', () => {
    render({ profile: { ...saved, source: 'default' } });
    const restored: NotebookProfileRestore[] = [];
    fixture.componentInstance.restore.subscribe(change => restored.push(change));
    click('Restablecer de cero');
    const [reset] = confirms();
    expect(reset.message()).toContain('ya usa la configuración de todas tus conversaciones');
    reset.confirmed.emit();
    fixture.detectChanges();
    click('Guardar');
    // Nothing of its own to drop: the drawer stays open and says what to do.
    expect(restored).toEqual([]);
    expect(fixture.componentInstance.open()).toBe(true);
    expect(text()).toContain('no hay nada propio para borrar');

    const toggle = fixture.debugElement.query(By.directive(GenericSwitch))
      .componentInstance as GenericSwitch;
    toggle.checked.set(true);
    fixture.detectChanges();
    expect(text()).not.toContain('no hay nada propio para borrar');
    click('Guardar');
    expect(restored).toEqual([{ everywhere: true, ownProfile: false }]);
  });

  it('drops the default too when restarting the default conversation', () => {
    render({ inConversation: false, profile: { ...saved, source: 'default' } });
    const restored: NotebookProfileRestore[] = [];
    fixture.componentInstance.restore.subscribe(everywhere => restored.push(everywhere));
    click('Restablecer de cero');
    const [reset] = confirms();
    expect(reset.message()).toContain('el asistente vuelve a su configuración de base');
    reset.confirmed.emit();
    fixture.detectChanges();
    click('Guardar');
    expect(restored).toEqual([{ everywhere: true, ownProfile: false }]);
  });

  it('offers restarting from scratch only when something is written or chosen', () => {
    render({ profile: { ...saved, displayName: null, instructions: null } });
    expect(buttonNamed('Restablecer de cero')?.disabled).toBe(false);
    for (const option of ['Motivador', 'Con ejemplos', 'Avanzada', 'Breves']) click(option);
    expect(pressed()).toEqual([]);
    expect(buttonNamed('Restablecer de cero')?.disabled).toBe(true);
  });

  it('maps the switch to saving as the default, fixed on in the default conversation', () => {
    render();
    const sent: NotebookProfileInput[] = [];
    fixture.componentInstance.save.subscribe(input => sent.push(input));
    const toggle = fixture.debugElement.query(By.directive(GenericSwitch))
      .componentInstance as GenericSwitch;
    expect(toggle.label()).toBe('Usar en todas mis conversaciones');
    expect(toggle.hint()).toBe('Si está apagado, solo vale para esta conversación.');
    expect(toggle.checked()).toBe(false);
    toggle.checked.set(true);
    fixture.detectChanges();
    click('Guardar');
    expect(sent[0]).toMatchObject({ saveAsDefault: true });

    fixture.destroy();
    render({ inConversation: false });
    const fixed = fixture.debugElement.query(By.directive(GenericSwitch))
      .componentInstance as GenericSwitch;
    expect(fixed.checked()).toBe(true);
    expect(fixed.disabled()).toBe(true);
  });

  it('shows the key in use and, until the backend can save it, the choice is off', () => {
    render({ keySource: 'course', courseKeySummary: 'Interacciones 34/40 · créditos 12.50' });
    click('Key y modelo');
    expect(text()).toContain('Key del curso');
    expect(text()).toContain('Interacciones 34/40 · créditos 12.50');
    expect(text()).toContain('Mi key');
    expect(text()).toContain('Cambiar de key no reinicia tus interacciones del período.');
    expect(text()).toContain('Pronto vas a poder elegir con qué key responde.');
    // "Tus keys" only with the own key chosen.
    expect(text()).not.toContain('Tus keys');
    expect(buttonNamed('Restablecer de cero')).toBeUndefined();
  });

  it('shows "Tus keys" with the own key, and asks before leaving for the profile', () => {
    render({ keySource: 'student', hasOwnKey: true });
    let left = 0;
    fixture.componentInstance.manageKeys.subscribe(() => left++);
    click('Key y modelo');
    expect(text()).toContain('Sin interacciones del curso ni créditos · tope diario 300');
    expect(text()).toContain('Tus keys');
    click('Administrar mis keys');
    const leave = confirms()[1];
    expect(leave.open()).toBe(true);
    expect(leave.title()).toBe('¿Salir de la configuración?');
    expect(leave.confirmLabel()).toBe('Ir a mis keys');
    expect(left).toBe(0);
    leave.confirmed.emit();
    expect(left).toBe(1);
  });

  it('lets the student choose the key once the flag is on', () => {
    render({ keySource: 'course', hasOwnKey: true, keyChoiceEnabled: true });
    click('Key y modelo');
    expect(text()).not.toContain('Pronto vas a poder elegir');
    const own = [...body().querySelectorAll<HTMLInputElement>('input[type="radio"]')].find(
      input => input.value === 'student',
    );
    own?.click();
    fixture.detectChanges();
    expect(text()).toContain('Tus keys');
  });

  it('tells a profile that could not be read, and asks to read it again', () => {
    render({ profile: undefined, profileFailed: true });
    let reloads = 0;
    fixture.componentInstance.reloadProfile.subscribe(() => reloads++);
    expect(text()).toContain('No pudimos cargar el perfil.');
    click('Reintentar');
    expect(reloads).toBe(1);
  });
});
