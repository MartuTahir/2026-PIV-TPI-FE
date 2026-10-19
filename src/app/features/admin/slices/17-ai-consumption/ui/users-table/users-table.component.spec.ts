import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';

import { ConsumptionRole } from '../../data-access/ai-consumption.models';
import {
  MOCK_PROFESSOR,
  MOCK_STUDENT,
  PROFESSOR_UUID,
  STUDENT_UUID,
} from '../../data-access/ai-consumption-users.fixture';
import { UsersTableComponent } from './users-table.component';

describe('UsersTableComponent', () => {
  let fixture: ComponentFixture<UsersTableComponent>;
  let component: UsersTableComponent;

  async function render(role: ConsumptionRole): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [UsersTableComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();
    fixture = TestBed.createComponent(UsersTableComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput(
      'users',
      role === 'PROFESSOR' ? [MOCK_PROFESSOR] : [MOCK_STUDENT],
    );
    fixture.componentRef.setInput('role', role);
    fixture.detectChanges();
  }

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const text = (): string => (host().textContent ?? '').replace(/\s+/g, ' ').trim();

  it('renders a student with real money and no id while the name is unknown', async () => {
    // GIVEN / WHEN
    await render('STUDENT');

    // THEN
    const student = component.rows()[0];
    expect(text()).toContain('Usuario sin nombre');
    expect(text()).not.toContain('09819779');
    expect(student['allocated']).toBe('US$ 50,00');
    expect(student['consumed']).toBe('US$ 16,75');
    expect(student['remaining']).toBe('US$ 33,25');
    expect(student['calls']).toBe('12');
    expect(student['tokens']).toBe('3000');
  });

  it('shows "No aplica" for the allocated and remaining of a professor', async () => {
    // GIVEN / WHEN
    await render('PROFESSOR');

    // THEN
    const professor = component.rows()[0];
    expect(professor['allocated']).toBe('No aplica');
    expect(professor['remaining']).toBe('No aplica');
    expect(professor['consumed']).not.toBe('No aplica');
    expect(text()).toContain('No aplica');
  });

  it('prints money with the separators of the Spanish locale', async () => {
    // GIVEN / WHEN
    await render('STUDENT');

    // THEN: the string stays exact: 16.7500 -> US$ 16,75
    expect(String(component.rows()[0]['consumed'])).toBe('US$ 16,75');
  });

  it('translates every column header', async () => {
    // GIVEN / WHEN
    await render('STUDENT');

    // THEN
    expect(component.columns().map(c => c.header)).toEqual([
      'Usuario',
      'Asignado',
      'Consumido',
      'Restante',
      'Llamadas',
      'Tokens',
      'Curso',
    ]);
  });

  it('aligns the money and count columns to the right', async () => {
    // GIVEN / WHEN
    await render('STUDENT');

    // THEN
    const aligned = component
      .columns()
      .filter(c => c.align === 'right')
      .map(c => c.key);
    expect(aligned).toEqual(['allocated', 'consumed', 'remaining', 'calls', 'tokens']);
  });

  it('never puts a user or course id in the rows nor in a title', async () => {
    // GIVEN / WHEN
    await render('STUDENT');

    // THEN
    expect(Object.values(component.rows()[0])).not.toContain(STUDENT_UUID);
    expect(host().querySelector('[title]')).toBeNull();
  });

  it('shows "Curso sin nombre" while the course name is unknown', async () => {
    // GIVEN / WHEN
    await render('STUDENT');

    // THEN
    expect(component.rows()[0]['course']).toBe('Curso sin nombre');
  });

  it('shows the resolved course name when courseNames has it', async () => {
    // GIVEN
    await render('STUDENT');

    // WHEN
    fixture.componentRef.setInput(
      'courseNames',
      new Map([[MOCK_STUDENT.courseCohortId, 'Programación IV']]),
    );
    fixture.detectChanges();

    // THEN
    expect(component.rows()[0]['course']).toBe('Programación IV');
  });

  it('shows the resolved user name when userNames has it', async () => {
    // GIVEN
    await render('STUDENT');

    // WHEN
    fixture.componentRef.setInput('userNames', new Map([[STUDENT_UUID, 'Ana María Pérez']]));
    fixture.detectChanges();

    // THEN: the name replaces the fallback, with no id beside it
    const row = component.rows()[0];
    expect(row['user']).toBe('Ana María Pérez');
    expect(row['unnamed']).toBe(false);
    expect(text()).toContain('Ana María Pérez');
    expect(text()).not.toContain('Usuario sin nombre');
    expect(text()).not.toContain('09819779');
  });

  it('keeps the fallback for a user whose name is not resolved', async () => {
    // GIVEN
    await render('STUDENT');

    // WHEN: the map only has another user
    fixture.componentRef.setInput('userNames', new Map([[PROFESSOR_UUID, 'Luis Gómez']]));
    fixture.detectChanges();

    // THEN
    expect(component.rows()[0]['user']).toBe('Usuario sin nombre');
    expect(component.rows()[0]['unnamed']).toBe(true);
  });
});
