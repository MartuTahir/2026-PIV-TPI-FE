import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { EnrollmentResponse, FinalAcademicStatusItem } from '../../data-access/enrollment.models';
import { CohortFinalStatusCardComponent } from './cohort-final-status-card.component';

function enrollment(id: string, extra: Partial<EnrollmentResponse> = {}): EnrollmentResponse {
  return {
    id,
    courseCohortId: 'cohort-1',
    studentId: `student-${id}`,
    studentNumber: `4${id}`,
    institutionalEmail: `${id}@frc.utn.edu.ar`,
    status: 'VALIDATED',
    enrollmentType: 'INVITATION',
    active: true,
    createdAt: '2026-03-01T00:00:00Z',
    ...extra,
  };
}

describe('CohortFinalStatusCardComponent', () => {
  let fixture: ComponentFixture<CohortFinalStatusCardComponent>;
  let component: CohortFinalStatusCardComponent;

  function render(
    inputs: {
      enrollments?: EnrollmentResponse[];
      loading?: boolean;
      loadError?: string;
      saving?: boolean;
      saveError?: string;
    } = {},
  ): void {
    fixture.componentRef.setInput('enrollments', inputs.enrollments ?? []);
    fixture.componentRef.setInput('loading', inputs.loading ?? false);
    fixture.componentRef.setInput('loadError', inputs.loadError ?? '');
    fixture.componentRef.setInput('saving', inputs.saving ?? false);
    fixture.componentRef.setInput('saveError', inputs.saveError ?? '');
    fixture.detectChanges();
  }

  function host(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function text(): string {
    return host().textContent ?? '';
  }

  function students(): HTMLElement[] {
    return [...host().querySelectorAll<HTMLElement>('.students .student')];
  }

  function badgeOf(index: number): string | undefined {
    return students()[index].querySelector('generic-badge')?.textContent?.trim();
  }

  /** The button that opens or folds the row of a student. */
  function toggle(index: number): HTMLButtonElement {
    return students()[index].querySelector<HTMLButtonElement>('button.toggle')!;
  }

  /** The four status buttons of a row. */
  function options(index: number): HTMLButtonElement[] {
    return [...students()[index].querySelectorAll<HTMLButtonElement>('generic-segmented button')];
  }

  function pressed(index: number): string | undefined {
    return options(index)
      .find(button => button.getAttribute('aria-pressed') === 'true')
      ?.textContent?.trim();
  }

  function saveButton(): HTMLButtonElement {
    return host().querySelectorAll<HTMLButtonElement>('.card-footer-action button')[0];
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [provideSpanishI18n()],
      imports: [CohortFinalStatusCardComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(CohortFinalStatusCardComponent);
    component = fixture.componentInstance;
  });

  it('says it is loading while the students are read', () => {
    render({ loading: true });

    expect(text()).toContain('Cargando alumnos...');
    expect(students().length).toBe(0);
  });

  it('shows the load failure with a retry', () => {
    const retried: unknown[] = [];
    component.retry.subscribe(() => retried.push(true));
    render({ loadError: 'Revisá tu conexión y tocá Reintentar.' });

    expect(text()).toContain('No pudimos leer los alumnos del curso');
    const retry = [...host().querySelectorAll('button')].find(button =>
      button.textContent?.includes('Reintentar'),
    );
    retry?.click();
    expect(retried.length).toBe(1);
  });

  it('says when the course has no approved students', () => {
    render({ enrollments: [] });

    expect(text()).toContain('No hay alumnos con la inscripción aprobada en este curso.');
  });

  it('lists the students by email, one below the other, with the status in the header', () => {
    render({
      enrollments: [enrollment('a', { finalAcademicStatus: 'REGULAR' }), enrollment('b')],
    });

    expect(students().map(row => row.querySelector('.toggle')?.textContent?.trim())).toEqual([
      'a@frc.utn.edu.ar',
      'b@frc.utn.edu.ar',
    ]);
    expect(badgeOf(0)).toBe('Regular');
    expect(badgeOf(1)).toBe('Sin cargar');
    expect(text()).toContain('Falta 1 de 2 alumnos.');
  });

  it('names a student by legajo without email, and by position without either', () => {
    render({
      enrollments: [
        enrollment('a', { institutionalEmail: undefined }),
        enrollment('b', { studentNumber: undefined, institutionalEmail: '  ' }),
      ],
    });

    expect(students()[0].querySelector('.toggle')?.textContent?.trim()).toBe('4a');
    expect(students()[1].querySelector('.toggle')?.textContent?.trim()).toBe('Alumno 2');
  });

  it('keeps the options folded until the row is opened, one row at a time', () => {
    render({ enrollments: [enrollment('a'), enrollment('b')] });

    expect(toggle(0).getAttribute('aria-expanded')).toBe('false');

    toggle(0).click();
    fixture.detectChanges();
    expect(toggle(0).getAttribute('aria-expanded')).toBe('true');

    toggle(1).click();
    fixture.detectChanges();
    expect(toggle(0).getAttribute('aria-expanded')).toBe('false');
    expect(toggle(1).getAttribute('aria-expanded')).toBe('true');
  });

  it('offers the four statuses and marks the current one', () => {
    render({ enrollments: [enrollment('a', { finalAcademicStatus: 'PROMOTED' })] });

    expect(options(0).map(button => button.textContent?.trim())).toEqual([
      'Promocionado',
      'Regular',
      'Libre',
      'Abandono',
    ]);
    expect(pressed(0)).toBe('Promocionado');
    expect(students()[0].querySelector('[role="group"]')?.getAttribute('aria-label')).toBe(
      'Situación final de a@frc.utn.edu.ar',
    );
  });

  it('picking a status updates the header, folds the row and marks it unsaved', () => {
    render({ enrollments: [enrollment('a'), enrollment('b')] });
    toggle(0).click();
    fixture.detectChanges();

    options(0)[2].click();
    fixture.detectChanges();

    expect(badgeOf(0)).toBe('Libre · sin guardar');
    expect(toggle(0).getAttribute('aria-expanded')).toBe('false');
    expect(component.rows()[0].unsaved).toBe(true);
    expect(component.rows()[1].unsaved).toBe(false);
  });

  it('saves only the rows that changed', () => {
    const saved: FinalAcademicStatusItem[][] = [];
    component.save.subscribe(items => saved.push(items));
    render({
      enrollments: [enrollment('a', { finalAcademicStatus: 'REGULAR' }), enrollment('b')],
    });

    expect(saveButton().disabled).toBe(true);

    component.choose('b', 'PROMOTED');
    fixture.detectChanges();
    expect(text()).toContain('Todos los alumnos tienen la situación final cargada.');
    expect(saveButton().disabled).toBe(false);

    saveButton().click();
    expect(saved).toEqual([[{ enrollmentId: 'b', finalAcademicStatus: 'PROMOTED' }]]);
  });

  it('speaks in singular for a course with a single student', () => {
    render({ enrollments: [enrollment('a')] });
    expect(text()).toContain('Falta la situación final del único alumno.');

    component.choose('a', 'REGULAR');
    fixture.detectChanges();
    expect(text()).toContain('El único alumno tiene la situación final cargada.');
  });

  it('ignores a value outside the catalog', () => {
    render({ enrollments: [enrollment('a')] });

    component.choose('a', 'APPROVED');

    expect(component.draft()).toEqual({});
  });

  it('keeps the bulk fill folded, and only for more than one missing student', () => {
    render({ enrollments: [enrollment('a'), enrollment('b')] });
    expect(host().querySelector('generic-disclosure.bulk')).toBeTruthy();

    render({ enrollments: [enrollment('a')] });
    expect(host().querySelector('generic-disclosure.bulk')).toBeNull();
  });

  it('starts the bulk fill without a status, so one click cannot load the same one to the whole course', () => {
    render({ enrollments: [enrollment('a'), enrollment('b')] });

    expect(component.bulkStatus()).toBe('');
    expect(component.fillDisabled()).toBe(true);

    component.bulkStatus.set('REGULAR');
    expect(component.fillDisabled()).toBe(false);
  });

  it('draws a status as a soft badge and the idle state as an outlined neutral one', () => {
    render({
      enrollments: [enrollment('a', { finalAcademicStatus: 'REGULAR' }), enrollment('b')],
    });

    expect(component.rows().map(row => [row.tone, row.appearance])).toEqual([
      ['primary', 'soft'],
      ['neutral', 'outline'],
    ]);
  });

  it('discards the unsaved choices and folds the open row', () => {
    render({ enrollments: [enrollment('a'), enrollment('b')] });
    component.choose('a', 'REGULAR');
    component.setOpen('b', true);

    component.discard();
    fixture.detectChanges();

    expect(component.draft()).toEqual({});
    expect(component.openId()).toBeNull();
    expect(badgeOf(0)).toBe('Sin cargar');
    expect(saveButton().disabled).toBe(true);
  });

  it('fills only the students still without a status', () => {
    render({
      enrollments: [
        enrollment('a', { finalAcademicStatus: 'PROMOTED' }),
        enrollment('b'),
        enrollment('c'),
      ],
    });

    component.bulkStatus.set('DROPPED_OUT');
    component.fillMissing();
    fixture.detectChanges();

    expect(component.draft()).toEqual({ b: 'DROPPED_OUT', c: 'DROPPED_OUT' });
    expect([badgeOf(0), badgeOf(1), badgeOf(2)]).toEqual([
      'Promocionado',
      'Abandono · sin guardar',
      'Abandono · sin guardar',
    ]);
  });

  it('drops the unsaved choices when the page hands a fresh list', () => {
    render({ enrollments: [enrollment('a')] });
    component.choose('a', 'REGULAR');

    render({ enrollments: [enrollment('a', { finalAcademicStatus: 'REGULAR' })] });

    expect(component.draft()).toEqual({});
    expect(text()).toContain('El único alumno tiene la situación final cargada.');
  });

  it('locks the options and shows the failure of the save', () => {
    render({
      enrollments: [enrollment('a')],
      saving: true,
      saveError: 'Esto solo se puede hacer mientras el curso está activo.',
    });

    expect(options(0).every(button => button.disabled)).toBe(true);
    expect(text()).toContain('Guardando...');
    expect(text()).toContain('No se guardó la situación final');
    expect(text()).toContain('Esto solo se puede hacer mientras el curso está activo.');
  });
});
