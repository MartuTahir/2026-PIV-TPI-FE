import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';

import { ConsumptionRole } from '../../data-access/ai-consumption.models';
import {
  MOCK_PROFESSOR,
  MOCK_STUDENT,
  PROFESSOR_UUID,
  STUDENT_UUID,
} from '../../data-access/ai-consumption-users.fixture';
import { UsersSort } from '../../data-access/users-sort';
import { UsersTableComponent } from './users-table.component';

describe('UsersTableComponent', () => {
  let fixture: ComponentFixture<UsersTableComponent>;
  let component: UsersTableComponent;

  /** Builds the table with one user of the role; the first render is left to the test. */
  async function setUp(role: ConsumptionRole): Promise<void> {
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
  }

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const text = (): string => (host().textContent ?? '').replace(/\s+/g, ' ').trim();

  it('rows_studentWithoutResolvedName_showsRealMoneyAndNoId', async () => {
    // GIVEN
    await setUp('STUDENT');

    // WHEN
    fixture.detectChanges();

    // THEN
    const student = component.rows()[0];
    expect(text()).toContain('Usuario sin nombre');
    expect(text()).not.toContain('09819779');
    expect(student['allocatedLabel']).toBe('US$ 50,00');
    expect(student['consumedLabel']).toBe('US$ 16,75');
    expect(student['remainingLabel']).toBe('US$ 33,25');
    expect(student['callsLabel']).toBe('12');
    expect(student['tokensLabel']).toBe('3.000');
  });

  it('rows_professor_showsNoAplicaForAllocatedAndRemaining', async () => {
    // GIVEN
    await setUp('PROFESSOR');

    // WHEN
    fixture.detectChanges();

    // THEN
    const professor = component.rows()[0];
    expect(professor['allocatedLabel']).toBe('No aplica');
    expect(professor['remainingLabel']).toBe('No aplica');
    expect(professor['consumedLabel']).not.toBe('No aplica');
    expect(text()).toContain('No aplica');
  });

  it('rows_spanishLocale_printsMoneyWithItsSeparators', async () => {
    // GIVEN
    await setUp('STUDENT');

    // WHEN
    fixture.detectChanges();

    // THEN: the string stays exact: 16.7500 -> US$ 16,75
    expect(String(component.rows()[0]['consumedLabel'])).toBe('US$ 16,75');
  });

  it('columns_spanishLocale_translatesEveryHeader', async () => {
    // GIVEN
    await setUp('STUDENT');

    // WHEN
    fixture.detectChanges();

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

  it('columns_moneyAndCounts_alignToTheRight', async () => {
    // GIVEN
    await setUp('STUDENT');

    // WHEN
    fixture.detectChanges();

    // THEN
    const aligned = component
      .columns()
      .filter(c => c.align === 'right')
      .map(c => c.key);
    expect(aligned).toEqual(['allocated', 'consumed', 'remaining', 'calls', 'tokens']);
  });

  it('rows_anyUser_neverCarryAnIdInTheRowsNorInATitle', async () => {
    // GIVEN
    await setUp('STUDENT');

    // WHEN
    fixture.detectChanges();

    // THEN
    expect(Object.values(component.rows()[0])).not.toContain(STUDENT_UUID);
    expect(host().querySelector('[title]')).toBeNull();
  });

  it('rows_courseNameUnknown_showsCursoSinNombre', async () => {
    // GIVEN
    await setUp('STUDENT');

    // WHEN
    fixture.detectChanges();

    // THEN
    expect(component.rows()[0]['course']).toBe('Curso sin nombre');
  });

  it('rows_courseNamesHaveTheCourse_showResolvedCourseName', async () => {
    // GIVEN
    await setUp('STUDENT');
    fixture.detectChanges();

    // WHEN
    fixture.componentRef.setInput(
      'courseNames',
      new Map([[MOCK_STUDENT.courseCohortId, 'Programación IV']]),
    );
    fixture.detectChanges();

    // THEN
    expect(component.rows()[0]['course']).toBe('Programación IV');
  });

  it('rows_userNamesHaveTheUser_showResolvedNameWithNoId', async () => {
    // GIVEN
    await setUp('STUDENT');
    fixture.detectChanges();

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

  it('rows_userNamesOnlyHaveAnotherUser_keepTheFallback', async () => {
    // GIVEN
    await setUp('STUDENT');
    fixture.detectChanges();

    // WHEN: the map only has another user
    fixture.componentRef.setInput('userNames', new Map([[PROFESSOR_UUID, 'Luis Gómez']]));
    fixture.detectChanges();

    // THEN
    expect(component.rows()[0]['user']).toBe('Usuario sin nombre');
    expect(component.rows()[0]['unnamed']).toBe(true);
  });
  it('columns_everyColumn_hasASortArrow', async () => {
    // GIVEN
    await setUp('STUDENT');

    // WHEN
    fixture.detectChanges();

    // THEN
    expect(component.columns().every(column => column.sortable)).toBe(true);
    expect(host().querySelectorAll('th button').length).toBe(7);
  });

  it('sortChange_adminClicksTheConsumedHeader_reportsAscendingThenDescending', async () => {
    // GIVEN
    await setUp('STUDENT');
    fixture.detectChanges();
    const sorts: UsersSort[] = [];
    component.sortChange.subscribe(sort => sorts.push(sort));
    const consumed = Array.from(host().querySelectorAll<HTMLButtonElement>('th button')).find(
      button => button.textContent?.includes('Consumido'),
    )!;

    // WHEN
    consumed.click();
    fixture.detectChanges();
    consumed.click();

    // THEN: the page sorts every row with it, from the smallest and then from the largest
    expect(sorts).toEqual([
      { key: 'consumed', direction: 'asc' },
      { key: 'consumed', direction: 'desc' },
    ]);
  });
});
