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
  readonly points: string[] = [];
  toggles = 0;
  edits = 0;
  removals = 0;
}

describe('QuizQuestionRowComponent', () => {
  let fixture: ComponentFixture<HostComponent>;
  let host: HostComponent;
  let element: HTMLElement;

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
    expect(element.querySelector('select')?.value).toBe('50,00');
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
    const select = element.querySelector('select')!;
    select.value = '40,00';
    select.dispatchEvent(new Event('change'));

    expect(host.points).toEqual(['40,00']);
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
});
