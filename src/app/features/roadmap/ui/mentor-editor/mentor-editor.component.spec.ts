import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import type { CourseMentor } from '../../data-access/mentor/course-mentor.service';
import { AvatarModularService } from '../../engine/avatar-modular.service';
import { DEFAULT_MENTOR_LOOK } from '../../domain/npc/mentor-look';
import { MentorEditorComponent } from './mentor-editor.component';

/** Test access to the editor's protected state (what the template binds). */
interface EditorState {
  name: { (): string; set(v: string): void };
  hair: () => string;
  beard: { set(v: boolean): void };
  hairColor: { set(v: string): void };
  changed: () => boolean;
  onHair(v: string): void;
  submit(): void;
  restoreDefaults(): void;
}

describe('MentorEditorComponent (T-69.2)', () => {
  let fixture: ComponentFixture<MentorEditorComponent>;
  let saved: CourseMentor[];

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideSpanishI18n(),
        // The 3D preview is not under test here: no avatar is ever built
        {
          provide: AvatarModularService,
          useValue: { buildAvatar: vi.fn(() => new Promise(() => undefined)) },
        },
      ],
    });
  });

  afterEach(() => fixture?.destroy());

  function render(mentor: CourseMentor = { name: null, look: null }): {
    el: HTMLElement;
    state: EditorState;
  } {
    fixture = TestBed.createComponent(MentorEditorComponent);
    fixture.componentRef.setInput('mentor', mentor);
    saved = [];
    fixture.componentInstance.save.subscribe(m => saved.push(m));
    fixture.detectChanges();
    return {
      el: fixture.nativeElement as HTMLElement,
      state: fixture.componentInstance as unknown as EditorState,
    };
  }

  const saveButton = (el: HTMLElement): HTMLButtonElement =>
    [...el.querySelectorAll<HTMLButtonElement>('.mentor-actions button')].find(
      b => b.textContent?.includes('Guardar') || b.textContent?.includes('Guardando'),
    )!;

  it('shows Hernán as the name to keep when the course never changed it', () => {
    const { el } = render();
    const input = el.querySelector<HTMLInputElement>('generic-input input')!;
    expect(input.value).toBe('');
    expect(input.placeholder).toBe('Hernán');
    expect(el.textContent).toContain('Personaje guía');
  });

  it('tells the page whether the form holds unsaved changes', () => {
    const { state } = render({ name: 'Marta', look: null });
    const dirty: boolean[] = [];
    fixture.componentInstance.dirtyChange.subscribe(value => dirty.push(value));

    state.name.set('Rosa');
    fixture.detectChanges();
    state.name.set('Marta');
    fixture.detectChanges();

    expect(dirty).toEqual([true, false]);
  });

  it('fills the form with what the course saved', () => {
    const { el, state } = render({ name: 'Marta', look: { ...DEFAULT_MENTOR_LOOK, hair: 'long' } });
    expect(el.querySelector<HTMLInputElement>('generic-input input')!.value).toBe('Marta');
    expect(state.hair()).toBe('long');
  });

  it('Save only works once something changed', () => {
    const { el, state } = render();
    expect(saveButton(el).disabled).toBe(true);

    state.name.set('Marta');
    fixture.detectChanges();
    expect(state.changed()).toBe(true);
    expect(saveButton(el).disabled).toBe(false);
  });

  it('hides the hair color for a bald guide and the beard color without a beard', () => {
    const { el, state } = render();
    expect(el.textContent).toContain('Color del pelo');
    expect(el.textContent).toContain('Color de la barba');

    state.onHair('bald');
    state.beard.set(false);
    fixture.detectChanges();
    expect(el.textContent).not.toContain('Color del pelo');
    expect(el.textContent).not.toContain('Color de la barba');
  });

  it('ignores a hair value it does not offer', () => {
    const { state } = render();
    state.onHair('mohawk');
    expect(state.hair()).toBe(DEFAULT_MENTOR_LOOK.hair);
  });

  it('saves the cleaned name and the chosen look', () => {
    const { state } = render();
    state.name.set('  Marta  ');
    state.onHair('bald');
    state.hairColor.set('#1e1726');
    state.submit();

    expect(saved).toEqual([
      { name: 'Marta', look: { ...DEFAULT_MENTOR_LOOK, hair: 'bald', hairColor: '#1e1726' } },
    ]);
  });

  it('saves a look equal to Hernán’s as null, so the course follows the default', () => {
    const { state } = render({ name: null, look: { ...DEFAULT_MENTOR_LOOK, hair: 'long' } });
    state.onHair(DEFAULT_MENTOR_LOOK.hair);
    state.submit();

    expect(saved).toEqual([{ name: null, look: null }]);
  });

  it('"back to the original" restores Hernán in the form, and still needs Save', () => {
    const { state } = render({ name: 'Marta', look: { ...DEFAULT_MENTOR_LOOK, beard: false } });
    state.restoreDefaults();

    expect(state.name()).toBe('');
    expect(saved).toEqual([]);
    expect(state.changed()).toBe(true);
    state.submit();
    expect(saved).toEqual([{ name: null, look: null }]);
  });

  it('does not save twice while a save is in flight, and shows its error', () => {
    const { el, state } = render();
    fixture.componentRef.setInput('saving', true);
    fixture.componentRef.setInput('error', 'No pudimos guardar');
    state.name.set('Marta');
    fixture.detectChanges();
    state.submit();

    expect(saved).toEqual([]);
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('No pudimos guardar');
    expect(saveButton(el).textContent).toContain('Guardando');
  });

  it('a new saved value (after a save) resets the form to it', () => {
    const { state } = render();
    state.name.set('Borrador');
    fixture.componentRef.setInput('mentor', { name: 'Marta', look: null });
    fixture.detectChanges();

    expect(state.name()).toBe('Marta');
    expect(state.changed()).toBe(false);
  });
});
