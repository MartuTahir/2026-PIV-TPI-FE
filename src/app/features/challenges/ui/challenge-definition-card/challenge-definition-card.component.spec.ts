import { ComponentFixture, TestBed } from '@angular/core/testing';
import { it } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ChallengeDefinitionCardComponent } from './challenge-definition-card.component';

const elementOf = (fixture: ComponentFixture<ChallengeDefinitionCardComponent>): HTMLElement =>
  fixture.nativeElement as HTMLElement;

describe('ChallengeDefinitionCardComponent', () => {
  let fixture: ComponentFixture<ChallengeDefinitionCardComponent>;
  let component: ChallengeDefinitionCardComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ChallengeDefinitionCardComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();
    fixture = TestBed.createComponent(ChallengeDefinitionCardComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it.each<[string, number]>([
    ['7', 7],
    ['14', 14],
    ['30', 30],
  ])('computes the %s day deadline preset locally at 23:59', (preset, days) => {
    const expected = new Date();
    expected.setDate(expected.getDate() + Number(days));
    const expectedDate = `${expected.getFullYear()}-${String(expected.getMonth() + 1).padStart(2, '0')}-${String(expected.getDate()).padStart(2, '0')}`;

    component.setDeadlineMode(preset);

    expect(component.deadlineDate()).toBe(expectedDate);
    expect(component.deadlineTime()).toBe('23:59');
  });

  it('clears the date and time for “Sin fecha límite”', () => {
    component.deadlineDate.set('2026-11-20');
    component.deadlineTime.set('23:59');

    component.setDeadlineMode('none');

    expect(component.deadlineDate()).toBe('');
    expect(component.deadlineTime()).toBe('');
    expect(component.deadlineMode()).toBe('none');
  });

  it('shows date controls only for a custom opening or deadline', () => {
    const root = elementOf(fixture);
    expect(root.querySelector('.opens-at')?.classList.contains('is-off')).toBe(true);
    expect(root.querySelector('.due-at')?.classList.contains('is-off')).toBe(true);

    component.setOpeningMode('date');
    component.setDeadlineMode('custom');
    fixture.detectChanges();

    expect(root.querySelector('.opens-at')?.classList.contains('is-off')).toBe(false);
    expect(root.querySelector('.due-at')?.classList.contains('is-off')).toBe(false);
  });

  it('hides practical fields for theoretical challenges', () => {
    component.type.set('THEORETICAL');
    fixture.detectChanges();

    expect(elementOf(fixture).querySelector('.practical-only')).toBeNull();
  });

  it('disables both type options when the type is locked', () => {
    fixture.componentRef.setInput('isTypeLocked', true);
    fixture.detectChanges();

    expect(component.typeOptions().every(option => option.disabled)).toBe(true);
  });

  it('renders title, description and date errors with invalid field feedback', () => {
    fixture.componentRef.setInput('titleError', 'Completá el título.');
    fixture.componentRef.setInput('descriptionError', 'La descripción es demasiado larga.');
    fixture.componentRef.setInput('deadlineError', 'Elegí una fecha válida.');
    fixture.detectChanges();

    const root = elementOf(fixture);
    expect(root.querySelector('#challenge-editor-errors')?.getAttribute('role')).toBe('alert');
    expect(root.textContent).toContain('Completá el título.');
    expect(root.textContent).toContain('La descripción es demasiado larga.');
    expect(root.textContent).toContain('Elegí una fecha válida.');
  });

  it('renders type and difficulty errors in accessible danger callouts', () => {
    fixture.componentRef.setInput('typeError', 'Elegí un tipo válido.');
    fixture.componentRef.setInput('difficultyError', 'Elegí una dificultad válida.');
    fixture.detectChanges();

    const alerts = elementOf(fixture).querySelectorAll('.err[role="alert"]');
    expect(alerts.length).toBe(2);
    expect(alerts[0].textContent).toContain('Elegí un tipo válido.');
    expect(alerts[1].textContent).toContain('Elegí una dificultad válida.');
  });
});
