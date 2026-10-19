import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';

import { UserConsumption } from '../../data-access/ai-consumption.models';
import {
  COURSE_UUID,
  MOCK_PROFESSOR,
  PROFESSOR_UUID,
} from '../../data-access/ai-consumption-users.fixture';
import { ProfessorsTableComponent } from './professors-table.component';

const CHEAP_PROFESSOR: UserConsumption = {
  ...MOCK_PROFESSOR,
  userId: 'b2c3d4e5-0000-4000-8000-000000000002',
  consumedUsd: '0.5000',
  calls: 1_250,
  tokens: 12_345,
};

describe('ProfessorsTableComponent', () => {
  let fixture: ComponentFixture<ProfessorsTableComponent>;
  let component: ProfessorsTableComponent;

  async function render(names: [string, string][] = []): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [ProfessorsTableComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();
    fixture = TestBed.createComponent(ProfessorsTableComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('professors', [MOCK_PROFESSOR, CHEAP_PROFESSOR]);
    fixture.componentRef.setInput('userNames', new Map(names));
    fixture.componentRef.setInput('courseNames', new Map([[COURSE_UUID, 'Programación IV']]));
    fixture.detectChanges();
  }

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const headers = (): string[] =>
    Array.from(host().querySelectorAll('th')).map(th => (th.textContent ?? '').trim());
  const firstColumn = (): string[] =>
    Array.from(host().querySelectorAll('tbody tr td:first-child')).map(td =>
      (td.textContent ?? '').replace(/\s+/g, ' ').trim(),
    );

  it('shows cost, calls and tokens per professor and course, without the allocation columns', async () => {
    // GIVEN / WHEN
    await render([[PROFESSOR_UUID, 'Luis Gómez']]);

    // THEN
    expect(headers()).toEqual(['Profesor', 'Curso', 'Costo', 'Llamadas', 'Tokens', 'Detalle']);
    const row = component.rows()[1];
    expect(row['course']).toBe('Programación IV');
    expect(row['costLabel']).toBe('US$ 0,50');
    expect(row['callsLabel']).toBe('1.250');
    expect(row['tokensLabel']).toBe('12.345');
  });

  it('shows names, or "sin nombre" texts, and never an id', async () => {
    // GIVEN / WHEN: the second professor and every course but one have no resolved name
    await render([[PROFESSOR_UUID, 'Luis Gómez']]);
    fixture.componentRef.setInput('courseNames', new Map());
    fixture.detectChanges();

    // THEN
    expect(component.rows()[0]['professor']).toBe('Luis Gómez');
    expect(component.rows()[1]['professor']).toBe('Profesor sin nombre');
    expect(component.rows()[1]['unnamed']).toBe(true);
    expect(component.rows()[0]['course']).toBe('Curso sin nombre');
    const shown = (host().textContent ?? '') + host().innerHTML;
    expect(shown).not.toContain('a1b2c3d4');
    expect(shown).not.toContain('b2c3d4e5');
    expect(host().querySelector('[title]')).toBeNull();
  });

  it('sorts the page by the exact cost when the cost header is used', async () => {
    // GIVEN: the service order, highest cost first
    await render([[PROFESSOR_UUID, 'Luis Gómez']]);
    const sort = host().querySelector<HTMLButtonElement>('th button')!;

    // WHEN: ascending
    sort.click();
    fixture.detectChanges();

    // THEN
    expect(firstColumn()[0]).toContain('Profesor sin nombre');
    expect(host().querySelector('th[aria-sort]')?.getAttribute('aria-sort')).toBe('ascending');

    // AND WHEN: descending again
    sort.click();
    fixture.detectChanges();
    expect(firstColumn()[0]).toContain('Luis Gómez');
  });

  it('asks for the detail of the professor of the row, with a button named after them', async () => {
    // GIVEN
    await render([[PROFESSOR_UUID, 'Luis Gómez']]);
    const requested: string[] = [];
    component.detailRequested.subscribe(id => requested.push(id));

    // WHEN
    const button = host().querySelector<HTMLButtonElement>(
      'button[aria-label="Ver detalle de Luis Gómez"]',
    );
    button!.click();

    // THEN
    expect(requested).toEqual([PROFESSOR_UUID]);
  });

  it('names the table for assistive technology', async () => {
    // GIVEN / WHEN
    await render();

    // THEN
    expect(host().querySelector('caption')?.textContent?.trim()).toBe(
      'Consumo de IA de cada profesor por curso, del mayor costo al menor',
    );
  });
});
