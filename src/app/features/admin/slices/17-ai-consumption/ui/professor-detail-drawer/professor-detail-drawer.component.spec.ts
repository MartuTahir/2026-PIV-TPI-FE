import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';

import { COURSE_UUID, PROFESSOR_UUID } from '../../data-access/ai-consumption-users.fixture';
import { ProfessorDetail } from '../../data-access/professor-detail';
import { ProfessorDetailDrawerComponent } from './professor-detail-drawer.component';

const OTHER_COURSE = 'c0ffee00-0000-4000-8000-000000000002';

const DETAIL: ProfessorDetail = {
  userId: PROFESSOR_UUID,
  consumedUsd: '10.0000',
  calls: 5,
  tokens: 1_250,
  courses: [
    { courseCohortId: COURSE_UUID, consumedUsd: '8.0000', calls: 4, tokens: 1_000, sharePct: 80 },
    { courseCohortId: OTHER_COURSE, consumedUsd: '2.0000', calls: 1, tokens: 250, sharePct: 20 },
  ],
};

describe('ProfessorDetailDrawerComponent', () => {
  let fixture: ComponentFixture<ProfessorDetailDrawerComponent>;
  let component: ProfessorDetailDrawerComponent;

  async function render(inputs: Record<string, unknown> = {}): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [ProfessorDetailDrawerComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();
    fixture = TestBed.createComponent(ProfessorDetailDrawerComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('professorName', 'Luis Gómez');
    fixture.componentRef.setInput('courseNames', new Map([[COURSE_UUID, 'Programación IV']]));
    fixture.componentRef.setInput('detail', DETAIL);
    for (const [name, value] of Object.entries(inputs)) {
      fixture.componentRef.setInput(name, value);
    }
    fixture.detectChanges();
  }

  /** The kit renders the drawer panel outside the host, so the text is read from the document. */
  const text = (): string => (document.body.textContent ?? '').replace(/\s+/g, ' ').trim();

  afterEach(() => fixture?.destroy());

  it('titles the drawer with the professor and lists their totals', async () => {
    // GIVEN / WHEN
    await render();

    // THEN
    expect(text()).toContain('Luis Gómez');
    expect(component.totals()).toEqual([
      { label: 'Costo total', value: 'US$ 10,00' },
      { label: 'Llamadas', value: '5' },
      { label: 'Tokens', value: '1.250' },
      { label: 'Cursos', value: '2' },
    ]);
  });

  it('breaks the cost down per course with the share of each one', async () => {
    // GIVEN / WHEN
    await render();

    // THEN: the course with a name shows it, the other one "Curso sin nombre", never its id
    const lines = component.courseLines();
    expect(lines.map(line => line.name)).toEqual(['Programación IV', 'Curso sin nombre']);
    expect(document.body.textContent).not.toContain('c0ffee00');
    expect(lines[0].cost).toBe('US$ 8,00');
    expect(lines[0].share).toBe('80 % de su costo');
    expect(lines[1].usage).toBe('1 llamadas · 250 tokens');
  });

  it('hides the share when the professor spent nothing', async () => {
    // GIVEN / WHEN
    await render({
      detail: {
        ...DETAIL,
        consumedUsd: '0.0000',
        courses: [{ ...DETAIL.courses[0], consumedUsd: '0.0000', sharePct: null }],
      },
    });

    // THEN
    expect(component.courseLines()[0].share).toBe('');
    expect(text()).not.toContain('de su costo');
  });

  it('says plainly that the monthly history is not published yet', async () => {
    // GIVEN / WHEN
    await render();

    // THEN
    expect(text()).toContain('Historial mensual');
    expect(text()).toContain('Todavía no hay historial por mes');
  });

  it('warns when the service returned only part of the courses', async () => {
    // GIVEN / WHEN
    await render({ partial: true });

    // THEN
    expect(text()).toContain('El servicio devolvió solo una parte de los cursos');
  });

  it('emits closed when the drawer is dismissed', async () => {
    // GIVEN
    await render();
    let closed = 0;
    component.closed.subscribe(() => closed++);

    // WHEN
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();

    // THEN
    expect(closed).toBe(1);
  });
});
