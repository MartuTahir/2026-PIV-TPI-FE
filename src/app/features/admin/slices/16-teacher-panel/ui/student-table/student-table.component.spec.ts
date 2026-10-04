import { ComponentFixture, TestBed } from '@angular/core/testing';

import { StudentRowView } from '../../data-access/teacher-panel.view';
import { TeacherPanelStudentTableComponent } from './student-table.component';

const row = (index: number, overrides: Partial<StudentRowView> = {}): StudentRowView => ({
  studentId: `stu-${index}`,
  name: `Estudiante ${index}`,
  email: `estudiante${index}@alumnos.frc.utn.edu.ar`,
  hasAccount: true,
  legajo: `1000${String(index).padStart(2, '0')}`,
  riskWords: 'Riesgo alto',
  riskTone: 'red',
  progressTone: 'red',
  factors: 'Se quedó sin vidas',
  factorList: ['Se quedó sin vidas'],
  evolution: {
    trend: 'WORSENED',
    words: 'Empeoró',
    symbol: '▼',
    from: '🟡 Riesgo medio',
    to: '🔴 Riesgo alto',
  },
  computedAt: '02/10/2026 10:00',
  lastActivity: '01/10/2026 10:00',
  attempts: 10,
  passed: 4,
  passedText: '4 aprobados',
  progressMax: 10,
  failed: 6,
  failedText: '6 fallidos',
  livesExhausted: 1,
  livesExhaustedText: '1 vez',
  livesRemaining: null,
  livesMax: null,
  xpText: null,
  level: null,
  ...overrides,
});

const rows = (count: number): StudentRowView[] =>
  Array.from({ length: count }, (_, index) => row(index + 1));

describe('TeacherPanelStudentTableComponent', () => {
  let fixture: ComponentFixture<TeacherPanelStudentTableComponent>;
  let requested: string[];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TeacherPanelStudentTableComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(TeacherPanelStudentTableComponent);
    requested = [];
    fixture.componentInstance.detailRequested.subscribe(id => requested.push(id));
  });

  function show(list: StudentRowView[]): void {
    fixture.componentRef.setInput('rows', list);
    fixture.detectChanges();
  }

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  const bodyRows = (): HTMLElement[] =>
    Array.from(element().querySelectorAll<HTMLElement>('tbody tr'));

  const headers = (): string[] =>
    Array.from(element().querySelectorAll('thead th')).map(th => th.textContent?.trim() ?? '');

  /** The native button inside a kit button: it is the one that carries `disabled`. */
  const pagerButton = (label: string): HTMLButtonElement | undefined =>
    Array.from(element().querySelectorAll<HTMLElement>('.pager generic-button'))
      .find(button => button.textContent?.includes(label))
      ?.querySelector('button') ?? undefined;

  it('should show the name and the email of each student, not its id', () => {
    show([row(1)]);

    const text = bodyRows()[0].textContent ?? '';
    expect(text).toContain('Estudiante 1');
    expect(text).toContain('estudiante1@alumnos.frc.utn.edu.ar');
    expect(text).not.toContain('stu-1');
  });

  it('should show the legajo, the last activity and the status in words', () => {
    show([row(1, { legajo: '100001', lastActivity: '03/10/2026 09:35' })]);

    const text = bodyRows()[0].textContent ?? '';
    expect(text).toContain('100001');
    expect(text).toContain('03/10/2026 09:35');
    expect(text).toContain('Riesgo alto');
    expect(text).toContain('Se quedó sin vidas');
  });

  it('should draw the passed challenges as a bar named after passed and attempts', () => {
    show([row(1, { passed: 14, attempts: 18, progressMax: 18 })]);

    const bar = element().querySelector('tbody generic-progress [role="progressbar"]');
    expect(bar?.getAttribute('aria-valuenow')).toBe('14');
    expect(bar?.getAttribute('aria-valuemax')).toBe('18');
    expect(element().querySelector('tbody generic-progress')?.textContent).toContain('14/18');
  });

  it('should say how many challenges were passed and how many failed', () => {
    show([row(1, { passedText: '14 aprobados', failedText: '4 fallidos' })]);

    const chips = element().querySelector('tbody .chips')?.textContent ?? '';
    expect(chips).toContain('14 aprobados');
    expect(chips).toContain('4 fallidos');
  });

  it('should show where the risk came from and where it went when it moved', () => {
    show([row(1)]);

    const cell = element().querySelector('tbody .evolution')?.textContent ?? '';
    expect(cell).toContain('Empeoró');
    expect(cell).toContain('🟡 Riesgo medio');
    expect(cell).toContain('🔴 Riesgo alto');
    expect(element().querySelector('tbody .trend')?.getAttribute('data-trend')).toBe('WORSENED');
  });

  it('should say it is the first measurement and show only the current risk', () => {
    show([
      row(1, {
        evolution: {
          trend: 'UNKNOWN',
          words: 'Primera medición',
          symbol: '•',
          from: null,
          to: '🟢 Riesgo bajo',
        },
      }),
    ]);

    const cell = element().querySelector('tbody .evolution')?.textContent ?? '';
    expect(cell).toContain('Primera medición');
    expect(cell).toContain('🟢 Riesgo bajo');
    expect(cell).not.toContain('pasó a');
  });

  it('should keep lives and XP out of the table, so it does not scroll sideways', () => {
    show([row(1, { livesRemaining: 2, livesMax: 3, xpText: '8.900 XP', level: 4 })]);

    expect(headers()).not.toContain('Vidas restantes');
    expect(headers()).not.toContain('XP acumulado');
    expect(element().querySelector('[role="meter"]')).toBeNull();
    expect(element().textContent).not.toContain('8.900 XP');
  });

  it('should have a detail button per student that names the student for screen readers', () => {
    show([row(1)]);

    const button = element().querySelector<HTMLElement>('tbody .actions generic-button');
    expect(button?.textContent).toContain('Detalle');
    expect(button?.textContent).toContain('de Estudiante 1');
  });

  it('should ask for the detail of the student whose button is clicked', () => {
    show([row(1), row(2)]);

    const buttons = element().querySelectorAll<HTMLElement>('tbody .actions generic-button');
    buttons[1].click();

    expect(requested).toEqual(['stu-2']);
  });

  it('should list ten students per page and say which ones it shows', () => {
    show(rows(25));

    expect(bodyRows().length).toBe(10);
    expect(element().querySelector('.page-status')?.textContent).toContain(
      'Mostrando 1–10 de 25 alumnos',
    );
    expect(element().querySelector('.page-status')?.textContent).toContain('Página 1 de 3');
  });

  it('should go to the next page and back', () => {
    show(rows(25));

    pagerButton('Siguiente')?.click();
    fixture.detectChanges();

    expect(element().querySelector('.page-status')?.textContent).toContain(
      'Mostrando 11–20 de 25 alumnos',
    );
    expect(bodyRows()[0].textContent).toContain('Estudiante 11');

    pagerButton('Anterior')?.click();
    fixture.detectChanges();
    expect(bodyRows()[0].textContent).toContain('Estudiante 1');
  });

  it('should show the short last page', () => {
    show(rows(25));

    fixture.componentInstance.next();
    fixture.componentInstance.next();
    fixture.detectChanges();

    expect(bodyRows().length).toBe(5);
    expect(element().querySelector('.page-status')?.textContent).toContain(
      'Mostrando 21–25 de 25 alumnos',
    );
  });

  it('should disable the buttons that would leave the list', () => {
    show(rows(25));

    expect(pagerButton('Anterior')?.disabled).toBe(true);
    expect(pagerButton('Siguiente')?.disabled).toBe(false);

    fixture.componentInstance.next();
    fixture.componentInstance.next();
    fixture.detectChanges();

    expect(pagerButton('Siguiente')?.disabled).toBe(true);
  });

  it('should go back to the first page when the list changes', () => {
    // GIVEN: the user is on page 3
    show(rows(25));
    fixture.componentInstance.next();
    fixture.componentInstance.next();
    fixture.detectChanges();

    // WHEN: a filter leaves four students
    show(rows(4));

    // THEN: without the reset it would show a page that no longer exists, empty
    expect(bodyRows().length).toBe(4);
    expect(element().querySelector('.page-status')?.textContent).toContain('Página 1 de 1');
  });

  it('should never go past the ends of the list', () => {
    show(rows(3));

    fixture.componentInstance.previous();
    fixture.componentInstance.previous();
    fixture.detectChanges();
    expect(fixture.componentInstance.window().page).toBe(1);

    fixture.componentInstance.next();
    fixture.componentInstance.next();
    fixture.detectChanges();
    expect(fixture.componentInstance.window().page).toBe(1);
  });

  it('should be a table with a caption, column headers and a header per row', () => {
    show(rows(1));

    expect(element().querySelector('caption')?.textContent).toContain('Alumnos del curso');
    expect(element().querySelectorAll('thead th[scope="col"]').length).toBeGreaterThan(4);
    expect(element().querySelector('tbody th[scope="row"]')?.textContent).toContain('Estudiante 1');
  });

  it('should let a keyboard user scroll the table when it is wider than the screen', () => {
    show(rows(1));

    const region = element().querySelector('.table-scroll');
    expect(region?.getAttribute('tabindex')).toBe('0');
    expect(region?.getAttribute('role')).toBe('region');
    expect(region?.getAttribute('aria-label')).toBeTruthy();
  });
});
