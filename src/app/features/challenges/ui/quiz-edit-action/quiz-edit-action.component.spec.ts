import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { QuizEditAvailability } from '../../utils/quiz-edit-availability.util';
import { QuizEditActionComponent } from './quiz-edit-action.component';

describe('QuizEditActionComponent', () => {
  const setup = async (
    availability: QuizEditAvailability,
  ): Promise<{
    fixture: ComponentFixture<QuizEditActionComponent>;
    element: HTMLElement;
    edit: ReturnType<typeof vi.fn>;
  }> => {
    await TestBed.configureTestingModule({
      imports: [QuizEditActionComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();
    const fixture = TestBed.createComponent(QuizEditActionComponent);
    const edit = vi.fn();
    fixture.componentInstance.edit.subscribe(edit);
    fixture.componentRef.setInput('availability', availability);
    await fixture.whenStable();
    return { fixture, element: fixture.nativeElement as HTMLElement, edit };
  };

  const nativeButton = (element: HTMLElement): HTMLButtonElement =>
    element.querySelector('button')!;

  it('shows an enabled button that asks to edit when the questions can be edited', async () => {
    const { element, edit } = await setup('available');

    const button = nativeButton(element);
    expect(button.textContent).toContain('Editar preguntas');
    expect(button.disabled).toBe(false);
    expect(element.querySelector('generic-tooltip')).toBeNull();

    button.click();
    expect(edit).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['published', 'ya está publicado'],
    ['archived', 'está archivado'],
    ['attempts', 'Algún alumno ya empezó'],
  ] as const)('disables the button and explains why when it is %s', async (state, reason) => {
    const { element, edit } = await setup(state);

    const button = nativeButton(element);
    expect(button.disabled).toBe(true);
    button.click();
    expect(edit).not.toHaveBeenCalled();

    const host = element.querySelector('generic-tooltip')!;
    host.dispatchEvent(new Event('mouseenter'));
    TestBed.tick();
    expect(element.querySelector('[role="tooltip"]')?.textContent).toContain(reason);
  });

  it('lets a keyboard user reach the reason: the anchor around the disabled button is focusable', async () => {
    const { element } = await setup('attempts');

    const anchor = element.querySelector<HTMLElement>('.blocked')!;
    expect(anchor.tabIndex).toBe(0);
    expect(anchor.getAttribute('aria-label')).toContain('Algún alumno ya empezó');
  });

  it('keeps the button disabled while the attempts are being checked', async () => {
    const { element } = await setup('checking');

    expect(nativeButton(element).disabled).toBe(true);
    expect(element.querySelector('.blocked')?.getAttribute('aria-label')).toContain('Verificando');
  });
});
