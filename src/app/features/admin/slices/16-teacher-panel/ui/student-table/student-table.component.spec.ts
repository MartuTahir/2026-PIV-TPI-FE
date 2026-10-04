import { ComponentFixture, TestBed } from '@angular/core/testing';

import { StudentRowView } from '../../data-access/teacher-panel.view';
import { TeacherPanelStudentTableComponent } from './student-table.component';

const row = (index: number, overrides: Partial<StudentRowView> = {}): StudentRowView => ({
  studentId: `stu-${index}`,
  name: `Estudiante ${index}`,
  email: `estudiante${index}@alumnos.frc.utn.edu.ar`,
  legajo: `1000${String(index).padStart(2, '0')}`,
  riskWords: 'Riesgo alto',
  riskTone: 'red',
  progressTone: 'red',
  factors: 'Se quedó sin vidas',
  trend: '',
  lastActivity: '01/10/2026 10:00',
  attempts: 10,
  passed: 4,
  progressMax: 10,
  failed: 6,
  livesExhausted: 1,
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

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TeacherPanelStudentTableComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(TeacherPanelStudentTableComponent);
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

  /** The native button inside the kit button: it is the one that carries `disabled`. */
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
    show([row(1, { legajo: '100001', lastActivity: '03/10/2026 09:35', trend: 'Empeoró' })]);

    const text = bodyRows()[0].textContent ?? '';
    expect(text).toContain('100001');
    expect(text).toContain('03/10/2026 09:35');
    expect(text).toContain('Riesgo alto');
    expect(text).toContain('Empeoró');
    expect(text).toContain('Se quedó sin vidas');
  });

  it('should draw the passed challenges as a bar named after passed and attempts', () => {
    show([row(1, { passed: 14, attempts: 18, progressMax: 18 })]);

    const bar = element().querySelector('tbody generic-progress [role="progressbar"]');
    expect(bar?.getAttribute('aria-valuenow')).toBe('14');
    expect(bar?.getAttribute('aria-valuemax')).toBe('18');
    expect(element().querySelector('tbody generic-progress')?.textContent).toContain('14/18');
  });

  it('should leave out the lives and XP columns while no student has them', () => {
    show(rows(2));

    expect(headers()).not.toContain('Vidas restantes');
    expect(headers()).not.toContain('XP acumulado');
    expect(element().querySelector('[role="meter"]')).toBeNull();
  });

  it('should show the hearts of the lives when a student has them', () => {
    show([row(1, { livesRemaining: 2, livesMax: 3 }), row(2)]);

    expect(headers()).toContain('Vidas restantes');
    const meter = element().querySelector('[role="meter"]');
    expect(meter?.getAttribute('aria-valuenow')).toBe('2');
    expect(meter?.getAttribute('aria-valuemax')).toBe('3');
    expect(meter?.querySelectorAll('generic-icon').length).toBe(3);
  });

  it('should show a dash for a student without lives when others have them', () => {
    show([row(1, { livesRemaining: 3, livesMax: 3 }), row(2)]);

    expect(bodyRows()[1].querySelector('.lives')?.textContent?.trim()).toBe('—');
  });

  it('should show the XP and the level when a student has them', () => {
    show([row(1, { xpText: '8.900 XP', level: 4 })]);

    expect(headers()).toContain('XP acumulado');
    const cell = element().querySelector('tbody .xp');
    expect(cell?.textContent).toContain('8.900 XP');
    expect(cell?.querySelector('generic-level-badge')?.textContent).toContain('4');
  });

  it('should show the XP without a level badge when the level is missing', () => {
    show([row(1, { xpText: '100 XP', level: null })]);

    expect(element().querySelector('tbody .xp generic-level-badge')).toBeNull();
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
