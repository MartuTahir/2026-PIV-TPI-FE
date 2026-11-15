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
      canEdit?: boolean;
      saving?: boolean;
      saveError?: string;
    } = {},
  ): void {
    fixture.componentRef.setInput('enrollments', inputs.enrollments ?? []);
    fixture.componentRef.setInput('loading', inputs.loading ?? false);
    fixture.componentRef.setInput('loadError', inputs.loadError ?? '');
    fixture.componentRef.setInput('canEdit', inputs.canEdit ?? true);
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

  function rowSelects(): HTMLSelectElement[] {
    return [...host().querySelectorAll<HTMLSelectElement>('.students select')];
  }

  function saveButton(): HTMLButtonElement {
    const buttons = [...host().querySelectorAll<HTMLButtonElement>('.card-footer-action button')];
    return buttons[0];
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
    expect(rowSelects().length).toBe(0);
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

  it('lists each student by legajo and email, with the saved status selected', () => {
    render({ enrollments: [enrollment('a', { finalAcademicStatus: 'REGULAR' }), enrollment('b')] });

    expect(text()).toContain('4a · a@frc.utn.edu.ar');
    expect(text()).toContain('Falta 1 de 2 alumnos.');
    expect(rowSelects().map(select => select.value)).toEqual(['REGULAR', '']);
    // The hidden label names each select, so a screen reader says whose status it is.
    const second = rowSelects()[1];
    const label = host().querySelector(`label[for="${second.id}"]`);
    expect(label?.textContent?.trim()).toBe('Situación final de 4b · b@frc.utn.edu.ar');
  });

  it('speaks in singular for a course with a single student', () => {
    render({ enrollments: [enrollment('a')] });
    expect(text()).toContain('Falta la situación final del único alumno.');

    component.choose('a', 'REGULAR');
    fixture.detectChanges();
    expect(text()).toContain('El único alumno tiene la situación final cargada.');
  });

  it('names a student without legajo or email by position', () => {
    render({
      enrollments: [enrollment('a', { studentNumber: undefined, institutionalEmail: '  ' })],
    });

    expect(text()).toContain('Alumno 1');
  });

  it('saves only the rows that changed', () => {
    const saved: FinalAcademicStatusItem[][] = [];
    component.save.subscribe(items => saved.push(items));
    render({ enrollments: [enrollment('a', { finalAcademicStatus: 'REGULAR' }), enrollment('b')] });

    expect(saveButton().disabled).toBe(true);

    component.choose('b', 'PROMOTED');
    fixture.detectChanges();
    expect(text()).toContain('Todos los alumnos tienen la situación final cargada.');
    expect(saveButton().disabled).toBe(false);

    saveButton().click();
    expect(saved).toEqual([[{ enrollmentId: 'b', finalAcademicStatus: 'PROMOTED' }]]);
  });

  it('ignores a value outside the catalog', () => {
    render({ enrollments: [enrollment('a')] });

    component.choose('a', 'APPROVED');

    expect(component.draft()).toEqual({});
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
    expect(rowSelects().map(select => select.value)).toEqual([
      'PROMOTED',
      'DROPPED_OUT',
      'DROPPED_OUT',
    ]);
  });

  it('drops the unsaved choices when the page hands a fresh list', () => {
    render({ enrollments: [enrollment('a')] });
    component.choose('a', 'REGULAR');

    render({ enrollments: [enrollment('a', { finalAcademicStatus: 'REGULAR' })] });

    expect(component.draft()).toEqual({});
    expect(text()).toContain('El único alumno tiene la situación final cargada.');
  });

  it('is read-only without write access', () => {
    render({ enrollments: [enrollment('a')], canEdit: false });

    expect(rowSelects()[0].disabled).toBe(true);
    expect(saveButton().disabled).toBe(true);
    expect(text()).toContain('Solo la cargan un gestor o un docente con permiso de edición');
    expect(text()).not.toContain('Completar los que faltan con');
  });

  it('locks the controls and shows the failure of the save', () => {
    render({
      enrollments: [enrollment('a')],
      saving: true,
      saveError: 'Esto solo se puede hacer mientras el curso está activo.',
    });

    expect(rowSelects()[0].disabled).toBe(true);
    expect(text()).toContain('Guardando...');
    expect(text()).toContain('No se guardó la situación final');
    expect(text()).toContain('Esto solo se puede hacer mientras el curso está activo.');
  });
});
