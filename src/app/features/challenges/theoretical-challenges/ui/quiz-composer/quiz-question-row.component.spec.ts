import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { expect } from 'vitest';

import type { GenericSelectOption } from '@2026-p4-fe/ui';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { QuizQuestionRow } from './quiz-composer.models';
import { QuizQuestionRowComponent } from './quiz-question-row.component';

const baseRow: QuizQuestionRow = {
  key: 'bank-10',
  position: 2,
  statement: '¿Cuál es la complejidad de la búsqueda binaria?',
  typeLabel: 'Opción múltiple',
  pointsInput: '50,00',
  pointsError: '',
  locked: false,
  pendingBankWrite: false,
};

@Component({
  imports: [QuizQuestionRowComponent],
  template: `
    <ol>
      <li
        app-quiz-question-row
        [row]="row()"
        [pointsOptions]="pointsOptions()"
        [pointsMaxCents]="pointsMaxCents()"
        (pointsChange)="points.push($event)"
        (lockToggle)="toggles = toggles + 1"
        (edit)="edits = edits + 1"
        (remove)="removals = removals + 1"
      >
        <button type="button" class="drag-handle">⠿</button>
        <span aiActions class="ai-actions-probe">Aprobar</span>
      </li>
    </ol>
  `,
})
class HostComponent {
  readonly row = signal<QuizQuestionRow>(baseRow);
  readonly pointsOptions = signal<GenericSelectOption[]>([
    { value: '40,00', label: '40,00' },
    { value: '50,00', label: '50,00' },
  ]);
  readonly pointsMaxCents = signal<number | undefined>(4500);
  readonly points: string[] = [];
  toggles = 0;
  edits = 0;
  removals = 0;
}

describe('QuizQuestionRowComponent', () => {
  let fixture: ComponentFixture<HostComponent>;
  let host: HostComponent;
  let element: HTMLElement;

  const trigger = (): HTMLElement => element.querySelector<HTMLElement>('.tpi-select-trigger')!;

  /** Opens the points select and picks the option whose text is `label`. */
  const pick = (label: string): void => {
    trigger().click();
    fixture.detectChanges();
    const option = [...element.querySelectorAll<HTMLElement>('[role="option"]')].find(item =>
      item.textContent?.replace(/\s+/g, '').includes(label),
    );
    option!.click();
    fixture.detectChanges();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();
    fixture = TestBed.createComponent(HostComponent);
    host = fixture.componentInstance;
    element = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  it('shows the position, the statement, the type and the points', () => {
    expect(element.querySelector('.question-number')?.textContent?.trim()).toBe('2');
    expect(element.textContent).toContain(baseRow.statement);
    expect(element.textContent).toContain('Opción múltiple');
    expect(trigger().textContent).toContain('50,00');
  });

  it('projects the drag handle the page gives it', () => {
    expect(element.querySelector('li > .drag-handle')).not.toBeNull();
  });

  it('names a question without statement yet', () => {
    host.row.set({ ...baseRow, statement: '' });
    fixture.detectChanges();

    expect(element.querySelector('.statement')?.textContent?.trim()).not.toBe('');
  });

  it('marks a bank question that was edited here and will be written to the bank', () => {
    expect(element.textContent).not.toContain('Se guarda en el banco');

    host.row.set({ ...baseRow, pendingBankWrite: true });
    fixture.detectChanges();

    expect(element.textContent).toContain('Se guarda en el banco');
  });

  it('emits the points the professor picks', () => {
    pick('40,00');

    expect(host.points).toEqual(['40,00']);
  });

  it('shows the value of the question even when it is typed without its decimals', () => {
    host.row.set({ ...baseRow, pointsInput: '40' });
    fixture.detectChanges();

    expect(trigger().textContent).toContain('40,00');
  });

  describe('Personalizado', () => {
    const typeValue = (text: string): void => {
      const input = element.querySelector<HTMLInputElement>('.points-custom input')!;
      input.value = text;
      input.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    };
    const pressKey = (key: string): void => {
      element
        .querySelector('.points-custom generic-input')!
        .dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
      fixture.detectChanges();
    };
    const field = (): HTMLElement | null => element.querySelector<HTMLElement>('.points-custom');

    it('is the last item of the select, with a pencil, after the values of the page', () => {
      trigger().click();
      fixture.detectChanges();
      const labels = [...element.querySelectorAll('[role="option"]')].map(option =>
        option.textContent?.replace(/\s+/g, ''),
      );

      expect(labels).toEqual(['40,00', '50,00', '✎Personalizado']);
      expect(element.querySelector('.tpi-select-marker')?.textContent).toBe('✎');
    });

    it('opens a field in the row, prefilled with the value of the question, and keeps the select on it', () => {
      expect(field()).toBeNull();

      pick('Personalizado');

      expect(field()).not.toBeNull();
      expect(element.querySelector<HTMLInputElement>('.points-custom input')?.value).toBe('50,00');
      expect(trigger().textContent).toContain('Personalizado');
      expect(host.points).toEqual([]);
    });

    it('confirms a valid value with a comma and shows it written in the locale form', () => {
      pick('Personalizado');
      typeValue('12,25');
      pressKey('Enter');

      expect(host.points).toEqual(['12,25']);
      expect(field()).toBeNull();
    });

    it('writes a value typed with a dot in the locale form', () => {
      pick('Personalizado');
      typeValue('12.5');
      pressKey('Enter');

      expect(host.points).toEqual(['12,50']);
    });

    it('refuses a negative, a text and a value above the most of the question, and keeps the field open', () => {
      pick('Personalizado');

      typeValue('-3');
      pressKey('Enter');
      expect(host.points).toEqual([]);
      expect(field()?.textContent).toContain('Mayor a 0');

      typeValue('doce');
      pressKey('Enter');
      expect(field()?.textContent).toContain('No válido');

      typeValue('46');
      pressKey('Enter');
      expect(field()?.textContent).toContain('No puede pasar de 45,00');
      expect(host.points).toEqual([]);
    });

    it('accepts the most of the question itself', () => {
      pick('Personalizado');
      typeValue('45');
      pressKey('Enter');

      expect(host.points).toEqual(['45,00']);
    });

    it('drops the typed value on Escape: the select goes back to the value of the question', () => {
      pick('Personalizado');
      typeValue('12,25');
      pressKey('Escape');

      expect(field()).toBeNull();
      expect(host.points).toEqual([]);
      expect(trigger().textContent).toContain('50,00');
    });

    it('confirms a valid value when the field loses focus, and drops an empty one', () => {
      pick('Personalizado');
      typeValue('20');
      element
        .querySelector('.points-custom input')!
        .dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
      fixture.detectChanges();
      expect(host.points).toEqual(['20,00']);

      pick('Personalizado');
      typeValue('');
      element
        .querySelector('.points-custom input')!
        .dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
      fixture.detectChanges();
      expect(field()).toBeNull();
      expect(host.points).toEqual(['20,00']);
    });

    it('is available again once a value is confirmed, and the value is one of the options', () => {
      host.pointsOptions.set([...host.pointsOptions(), { value: '12,25', label: '12,25' }]);
      pick('Personalizado');
      typeValue('12,25');
      pressKey('Enter');
      host.row.set({ ...baseRow, pointsInput: '12,25', locked: true });
      fixture.detectChanges();

      trigger().click();
      fixture.detectChanges();
      const labels = [...element.querySelectorAll('[role="option"]')].map(option =>
        option.textContent?.replace(/\s+/g, ''),
      );

      expect(labels).toContain('12,25');
      expect(labels.at(-1)).toBe('✎Personalizado');
      expect(trigger().textContent).toContain('12,25');
    });
  });

  it('shows the points as a lock, open while automatic and closed once fixed', () => {
    const lock = (): HTMLElement => element.querySelector<HTMLElement>('.lock-toggle')!;
    const lockButton = (): HTMLButtonElement => lock().querySelector('button')!;
    expect(lock().getAttribute('aria-pressed')).toBe('false');
    expect(lockButton().getAttribute('aria-label')).toBe('Fijar el puntaje de la pregunta 2');
    expect(lockButton().textContent?.trim()).toBe('Fijar');
    expect(lock().querySelector('svg.lock-icon')).not.toBeNull();

    lockButton().click();
    expect(host.toggles).toBe(1);

    host.row.set({ ...baseRow, locked: true });
    fixture.detectChanges();
    expect(lock().getAttribute('aria-pressed')).toBe('true');
    expect(lock().classList).toContain('is-locked');
    expect(lockButton().textContent?.trim()).toBe('Liberar');
    expect(lockButton().getAttribute('aria-label')).toBe(
      'Liberar el puntaje de la pregunta 2: vuelve al reparto automático',
    );
  });

  it('outlines automatic points and fills fixed ones, so both states read apart', () => {
    const toggle = (): Element | null | undefined => element.querySelector('.lock-toggle button');
    expect(toggle()?.className).toContain('tpi-btn-ghost');

    host.row.set({ ...baseRow, locked: true });
    fixture.detectChanges();

    expect(toggle()?.className).toContain('tpi-btn-gold');
  });

  it('outlines the edit and remove actions', () => {
    const ghosts = [...element.querySelectorAll('.row-actions button')].filter(button =>
      button.className.includes('tpi-btn-ghost'),
    );

    expect(ghosts.length).toBe(2);
  });

  it('shows the error of invalid points', () => {
    host.row.set({ ...baseRow, pointsInput: 'abc', pointsError: 'No válido' });
    fixture.detectChanges();

    expect(element.textContent).toContain('No válido');
  });

  it('asks the page to edit or remove the question, naming it for screen readers', () => {
    const edit = element.querySelector<HTMLElement>('[aria-label="Editar la pregunta 2"]');
    const remove = element.querySelector<HTMLElement>('[aria-label="Quitar la pregunta 2"]');

    (edit?.querySelector('button') ?? edit)?.click();
    (remove?.querySelector('button') ?? remove)?.click();

    expect(host.edits).toBe(1);
    expect(host.removals).toBe(1);
  });

  it('keeps the actions of a question under AI review out of a quiz question', () => {
    expect(element.querySelector('.ai-actions-probe')).toBeNull();
  });

  describe('a generated question under review', () => {
    beforeEach(() => {
      host.row.set({ ...baseRow, aiReview: 'PENDING', pointsHidden: true });
      fixture.detectChanges();
    });

    it('looks like any question of the list, marked as waiting for review', () => {
      expect(element.querySelector('.question-number')?.textContent).toContain('2');
      expect(element.querySelector('.statement')?.textContent).toContain('búsqueda binaria');
      expect(element.textContent).toContain('IA · sin revisar');
    });

    it('has no points nor edit and remove: its actions are the review ones the page gives it', () => {
      expect(element.querySelector('.points')).toBeNull();
      expect(element.querySelector('[aria-label="Editar la pregunta 2"]')).toBeNull();
      expect(element.querySelector('.row-actions .ai-actions-probe')).not.toBeNull();
    });

    it('says when the professor approved it', () => {
      host.row.set({ ...baseRow, aiReview: 'APPROVED', pointsHidden: true });
      fixture.detectChanges();
      expect(element.textContent).toContain('IA · aprobada');
    });
  });

  describe('with the menu layout of the wizard (Figma 2.8b)', () => {
    let row: ComponentFixture<QuizQuestionRowComponent>;

    beforeEach(() => {
      row = TestBed.createComponent(QuizQuestionRowComponent);
      row.componentRef.setInput('row', { ...baseRow, categories: ['SQL', 'Joins'] });
      row.componentRef.setInput('menuLayout', true);
      row.detectChanges();
    });

    it('shows «Tipo · Categoría», «Puntos» and a ⋮ menu instead of the lock and the buttons', () => {
      const text = (row.nativeElement as HTMLElement).textContent ?? '';
      expect(text).toContain('Opción múltiple · SQL · Joins');
      expect(text).toContain('Puntos');
      expect((row.nativeElement as HTMLElement).querySelector('.lock-toggle')).toBeNull();
      expect((row.nativeElement as HTMLElement).querySelector('generic-dropdown')).not.toBeNull();
    });

    it('runs each entry of the menu through the outputs the buttons emit', () => {
      const component = row.componentInstance;
      const seen: string[] = [];
      component.edit.subscribe(() => seen.push('edit'));
      component.lockToggle.subscribe(() => seen.push('lock'));
      component.move.subscribe(offset => seen.push(`move${offset}`));
      component.remove.subscribe(() => seen.push('remove'));

      for (const item of component.menuItems()) component.onMenuSelect(item);

      expect(seen).toEqual(['edit', 'lock', 'move-1', 'move1', 'remove']);
    });

    it('does not offer to move the first question up nor the last one down', () => {
      row.componentRef.setInput('row', { ...baseRow, position: 1 });
      row.componentRef.setInput('last', true);

      const disabled = row.componentInstance
        .menuItems()
        .filter(item => item.disabled)
        .map(item => item.id);
      expect(disabled).toEqual(['up', 'down']);
    });
  });
});
