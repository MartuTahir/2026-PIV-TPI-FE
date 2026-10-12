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

  it('renders a student with real money and its abbreviated id', async () => {
    // GIVEN / WHEN
    await render('STUDENT');

    // THEN
    expect(component.rows()).toEqual([
      expect.objectContaining({
        user: 'Usuario 09819779…',
        id: '09819779…',
        allocated: expect.stringContaining('50'),
        consumed: expect.stringContaining('16.75'),
        remaining: expect.stringContaining('33.25'),
        calls: '12',
        tokens: '3000',
      }),
    ]);
  });

  it('shows "No aplica" for the allocated and remaining of a professor', async () => {
    // GIVEN / WHEN
    await render('PROFESSOR');

    // THEN
    const row = component.rows()[0];
    expect(row['allocated']).toBe('No aplica');
    expect(row['remaining']).toBe('No aplica');
    expect(row['consumed']).not.toBe('No aplica');
    expect(row['allocatedNoApplicable']).toBe(true);
    expect(row['remainingNoApplicable']).toBe(true);
  });

  it('uses the directory name when the user was resolved', async () => {
    // GIVEN / WHEN
    await render('STUDENT');
    fixture.componentRef.setInput(
      'directoryNames',
      new Map([[STUDENT_UUID, 'María García']]),
    );
    fixture.detectChanges();

    // THEN
    const row = component.rows()[0];
    expect(row['user']).toBe('María García');
    expect(row['fullId']).toBe('');
  });

  it('keeps the unusable fields reachable through the title when there is no name', async () => {
    // GIVEN / WHEN
    await render('PROFESSOR');

    // THEN
    const row = component.rows()[0];
    expect(row['fullId']).toBe(PROFESSOR_UUID);
  });

  it('prints money with the separators of the Spanish locale', async () => {
    // GIVEN / WHEN
    await render('STUDENT');
    const row = component.rows()[0];

    // THEN: the string stays exact: 16.7500 -> US$ 16,75
    expect(String(row['consumed'])).toBe('US$ 16,75');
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
    const aligned = component.columns().filter(c => c.align === 'right').map(c => c.key);
    expect(aligned).toEqual(['allocated', 'consumed', 'remaining', 'calls', 'tokens']);
  });
});