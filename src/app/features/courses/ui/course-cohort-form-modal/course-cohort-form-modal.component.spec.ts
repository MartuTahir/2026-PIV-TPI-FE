import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AuthService } from '../../../../core/auth/auth.service';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { CourseBaseResponse } from '../../data-access/course-base.models';
import {
  CloneCourseCohortRequest,
  CourseCohortItem,
  CreateCourseCohortRequest,
} from '../../data-access/course-cohort.models';
import {
  CourseCohortFormModalComponent,
  ProfessorOption,
} from './course-cohort-form-modal.component';

class MockAuthService {
  readonly currentUser = signal<{
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    role: string;
  } | null>(null);
}

const MOCK_COURSE_BASES: CourseBaseResponse[] = [
  {
    id: 'course-base-1',
    institutionId: 'institution-1',
    name: 'Programación IV',
    createdAt: '2026-09-20T00:00:00Z',
  },
  {
    id: 'course-base-2',
    institutionId: 'institution-1',
    name: 'Bases de Datos',
    createdAt: '2026-09-20T00:00:00Z',
  },
];

const MOCK_EXISTING_COHORTS: CourseCohortItem[] = [
  {
    id: 'cohort-1',
    courseBaseName: 'Programación IV',
    status: 'ACTIVE',
    startDate: '2026-03-01',
    endDate: '2026-07-01',
    professorRole: 'GESTOR',
  },
];

const MOCK_PROFESSORS: ProfessorOption[] = [
  { id: 'prof-1', name: 'Prof. Casamayor', email: 'casamayor@utn.edu.ar' },
  { id: 'prof-2', name: 'Prof. Martín González', email: 'mgonzalez@utn.edu.ar' },
];

describe('CourseCohortFormModalComponent', () => {
  let component: CourseCohortFormModalComponent;
  let fixture: ComponentFixture<CourseCohortFormModalComponent>;
  let authMock: MockAuthService;

  beforeEach(async () => {
    authMock = new MockAuthService();
    await TestBed.configureTestingModule({
      providers: [provideSpanishI18n(), { provide: AuthService, useValue: authMock }],
      imports: [CourseCohortFormModalComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(CourseCohortFormModalComponent);
    fixture.componentRef.setInput('courseBases', MOCK_COURSE_BASES);
    fixture.componentRef.setInput('professors', MOCK_PROFESSORS);
    fixture.componentRef.setInput('existingCohorts', MOCK_EXISTING_COHORTS);
    fixture.detectChanges();
    component = fixture.componentInstance;
  });

  it('filters course bases when courseBaseSearch is typed in searchable dropdown', () => {
    component.courseBaseSearch.set('datos');
    expect(component.filteredCourseBases()).toEqual([MOCK_COURSE_BASES[1]]);
  });

  it('selects course base and sets search input on selectCourseBase', () => {
    component.selectCourseBase(MOCK_COURSE_BASES[0]);
    expect(component.courseBaseId()).toBe('course-base-1');
    expect(component.courseBaseSearch()).toBe('Programación IV');
    expect(component.isCourseDropdownOpen()).toBe(false);
  });

  it('adds and removes assigned professors in multi-select', () => {
    component.addProfessor(MOCK_PROFESSORS[0]);
    component.addProfessor(MOCK_PROFESSORS[1]);
    expect(component.assignedProfessors().length).toBe(2);
    expect(component.assignedProfessorsNames()).toBe('Prof. Casamayor, Prof. Martín González');

    component.removeProfessor('prof-1');
    expect(component.assignedProfessors().length).toBe(1);
    expect(component.assignedProfessors()[0].id).toBe('prof-2');
  });

  it('navigates stepper forward when step validation passes', () => {
    expect(component.currentStep()).toBe(0);
    component.selectCourseBase(MOCK_COURSE_BASES[0]);

    component.nextStep();
    expect(component.currentStep()).toBe(1);

    component.startDate.set('2027-04-01');
    component.endDate.set('2027-07-31');

    component.nextStep();
    expect(component.currentStep()).toBe(2);
  });

  it('blocks nextStep when required course base is missing in step 0', () => {
    component.courseBaseId.set('');
    component.nextStep();
    expect(component.currentStep()).toBe(0);
    expect(component.courseBaseIdError()).toBe('Tenés que seleccionar una materia.');
  });

  it('shows immediate error when startDate is set before today', () => {
    component.startDate.set('2020-01-01');
    expect(component.startDateError()).toBe('La fecha de inicio no puede ser anterior a hoy.');
  });

  it('blocks nextStep and direct jump to step 2 when dates are invalid in step 1', () => {
    component.selectCourseBase(MOCK_COURSE_BASES[0]);
    component.currentStep.set(1);
    component.startDate.set('2020-01-01');
    component.endDate.set('2027-07-31');

    component.nextStep();
    expect(component.currentStep()).toBe(1);
    expect(component.startDateError()).toBe('La fecha de inicio no puede ser anterior a hoy.');

    // Attempting direct jump to step 2 via stepper
    component.onStepClick(2);
    expect(component.currentStep()).toBe(1);
  });

  it('rejects when startDate is after endDate', () => {
    component.selectCourseBase(MOCK_COURSE_BASES[0]);
    component.currentStep.set(1);
    component.startDate.set('2027-08-01');
    component.endDate.set('2027-04-01');

    component.nextStep();
    expect(component.endDateError()).toBe(
      'La fecha de fin debe ser posterior a la fecha de inicio.',
    );
  });

  it('emits complete payload when form is submitted on final step', () => {
    let payload: CreateCourseCohortRequest | undefined;
    component.submitted.subscribe(value => (payload = value));

    component.selectCourseBase(MOCK_COURSE_BASES[0]);
    component.addProfessor(MOCK_PROFESSORS[0]);
    component.addProfessor(MOCK_PROFESSORS[1]);
    component.startDate.set('2027-04-01');
    component.endDate.set('2027-07-31');
    component.modality.set('HYBRID');
    component.startTime.set('18:30');
    component.endTime.set('22:30');
    component.classroom.set('Aula 304');
    component.maxStudents.set('45');
    component.enrollmentDeadline.set('2027-04-15');

    component.submit(new Event('submit') as SubmitEvent);

    expect(payload).toEqual({
      courseBaseId: 'course-base-1',
      startDate: '2027-04-01',
      endDate: '2027-07-31',
      professorId: 'prof-1',
      professorIds: ['prof-1', 'prof-2'],
      settings: {
        modality: 'HYBRID',
        displayName: 'Programación IV',
        startTime: '18:30',
        endTime: '22:30',
        classroom: 'Aula 304',
        maxStudents: 45,
        enrollmentDeadline: '2027-04-15',
        professors: [
          {
            id: 'prof-1',
            name: 'Prof. Casamayor',
            email: 'casamayor@utn.edu.ar',
            role: 'Profesor',
          },
          {
            id: 'prof-2',
            name: 'Prof. Martín González',
            email: 'mgonzalez@utn.edu.ar',
            role: 'Profesor',
          },
        ],
        visibility: 'PRIVATE',
      },
      aiEnabled: true,
    });
  });

  it('sends the AI choice made in the last step', () => {
    let payload: CreateCourseCohortRequest | undefined;
    component.submitted.subscribe(value => (payload = value));

    component.selectCourseBase(MOCK_COURSE_BASES[0]);
    component.startDate.set('2027-04-01');
    component.endDate.set('2027-07-31');
    component.aiEnabled.set(false);

    component.submit(new Event('submit') as SubmitEvent);

    expect(payload?.aiEnabled).toBe(false);
  });

  it('validates maxStudents rejects 0, negative, and decimal values', () => {
    component.maxStudents.set('0');
    expect(component.maxStudentsError()).toBe('El cupo debe ser un número entero mayor a 0.');

    component.maxStudents.set('-1');
    expect(component.maxStudentsError()).toBe('El cupo debe ser un número entero mayor a 0.');

    component.maxStudents.set('10.5');
    expect(component.maxStudentsError()).toBe('El cupo debe ser un número entero mayor a 0.');

    component.maxStudents.set('50');
    expect(component.maxStudentsError()).toBe('');

    component.maxStudents.set('');
    expect(component.maxStudentsError()).toBe('');
  });

  it('emits cancelled event on cancel or back at step 0', () => {
    let cancelled = false;
    component.cancelled.subscribe(() => (cancelled = true));
    component.currentStep.set(0);
    component.onCancelOrBack();

    expect(cancelled).toBe(true);
  });

  it('steps back when onCancelOrBack is called on step 1 or 2', () => {
    component.currentStep.set(2);
    component.onCancelOrBack();
    expect(component.currentStep()).toBe(1);

    component.onCancelOrBack();
    expect(component.currentStep()).toBe(0);
  });

  it('handles clone mode with 2 visible options (ALL and CUSTOM) and submits clone payload with tags and visibility', () => {
    let clonePayload: { originCohortId: string; payload: CloneCourseCohortRequest } | undefined;
    component.cloneSubmitted.subscribe(value => (clonePayload = value));

    component.setCreationMode('CLONE');
    component.selectOriginCohort(MOCK_EXISTING_COHORTS[0]);
    component.cohortName.set('2026 - Programación IV Comisión B');

    expect(component.settingsInheritanceMode()).toBe('ALL');
    expect(component.inheritSettings()).toBe(true);

    // Switch to CUSTOM visible option
    component.setSettingsInheritanceMode('CUSTOM');
    expect(component.settingsInheritanceMode()).toBe('CUSTOM');
    expect(component.inheritSettings()).toBe(false);

    // Customize settings including tags and visibility
    component.setSettingInheritance('tags', true);
    component.setSettingInheritance('visibility', false);
    component.setSettingInheritance('color', true);

    expect(component.inheritTags()).toBe(true);
    expect(component.inheritVisibility()).toBe(false);
    expect(component.inheritColor()).toBe(true);

    component.nextStep();
    expect(component.currentStep()).toBe(1);

    component.startDate.set('2027-04-01');
    component.endDate.set('2027-07-31');

    component.submit(new Event('submit') as SubmitEvent);

    expect(clonePayload).toEqual({
      originCohortId: 'cohort-1',
      payload: {
        startDate: '2027-04-01',
        endDate: '2027-07-31',
        name: '2026 - Programación IV Comisión B',
        inheritSettings: false,
        inheritModality: false,
        inheritSchedule: false,
        inheritCapacity: false,
        inheritDescription: false,
        inheritColor: true,
        inheritTags: true,
        inheritVisibility: false,
        inheritProfessors: true,
        inheritSections: true,
        inheritRestrictions: true,
      },
    });
  });

  it('includes gitOrganization in payload when creating a cohort', () => {
    let payload: CreateCourseCohortRequest | undefined;
    component.submitted.subscribe(value => (payload = value));

    component.selectCourseBase(MOCK_COURSE_BASES[0]);
    component.gitOrganization.set('utn-frc-piv-2026');
    component.startDate.set('2027-04-01');
    component.endDate.set('2027-07-31');

    component.submit(new Event('submit') as SubmitEvent);

    expect(payload?.organization).toBe('utn-frc-piv-2026');
    expect(payload?.settings?.['gitOrganization']).toBe('utn-frc-piv-2026');
  });

  it('includes gitOrganization in payload when cloning a cohort', () => {
    let clonePayload: { originCohortId: string; payload: CloneCourseCohortRequest } | undefined;
    component.cloneSubmitted.subscribe(value => (clonePayload = value));

    component.setCreationMode('CLONE');
    component.selectOriginCohort(MOCK_EXISTING_COHORTS[0]);
    component.cohortName.set('2026 - Programación IV Comisión Clonada');
    component.gitOrganization.set('utn-frc-piv-2026-cloned');
    component.startDate.set('2027-04-01');
    component.endDate.set('2027-07-31');

    component.submit(new Event('submit') as SubmitEvent);

    expect(clonePayload?.payload.organization).toBe('utn-frc-piv-2026-cloned');
    expect(clonePayload?.payload.gitOrganization).toBe('utn-frc-piv-2026-cloned');
  });

  it('auto-assigns the logged-in user when opening as a professor (role teacher) for a new cohort', () => {
    authMock.currentUser.set({
      id: 'prof-user-1',
      email: 'prof@utn.edu.ar',
      firstName: 'Juan',
      lastName: 'Pérez',
      role: 'teacher',
    });

    const profFixture = TestBed.createComponent(CourseCohortFormModalComponent);
    profFixture.componentRef.setInput('courseBases', MOCK_COURSE_BASES);
    profFixture.componentRef.setInput('professors', MOCK_PROFESSORS);
    profFixture.detectChanges();

    const profComp = profFixture.componentInstance;
    expect(profComp.assignedProfessors().length).toBe(1);
    expect(profComp.assignedProfessors()[0].id).toBe('prof-user-1');
    expect(profComp.assignedProfessors()[0].name).toBe('Juan Pérez');
    expect(profComp.canAddSelf()).toBe(false);

    let submittedPayload: CreateCourseCohortRequest | undefined;
    profComp.submitted.subscribe(p => (submittedPayload = p));
    profComp.selectCourseBase(MOCK_COURSE_BASES[0]);
    profComp.startDate.set('2027-04-01');
    profComp.endDate.set('2027-07-31');
    profComp.submit(new Event('submit') as SubmitEvent);

    expect(submittedPayload?.professorId).toBe('prof-user-1');
    expect(submittedPayload?.professorIds).toEqual(['prof-user-1']);
  });

  it('auto-assigns teacher after initial null user loads', () => {
    authMock.currentUser.set(null);

    const delayedFixture = TestBed.createComponent(CourseCohortFormModalComponent);
    delayedFixture.componentRef.setInput('courseBases', MOCK_COURSE_BASES);
    delayedFixture.componentRef.setInput('professors', MOCK_PROFESSORS);
    delayedFixture.detectChanges();

    const delayedComp = delayedFixture.componentInstance;
    expect(delayedComp.assignedProfessors().length).toBe(0);

    // Later the user session finishes loading
    authMock.currentUser.set({
      id: 'prof-user-delayed',
      email: 'delayed@utn.edu.ar',
      firstName: 'María',
      lastName: 'Gómez',
      role: 'teacher',
    });
    delayedFixture.detectChanges();

    expect(delayedComp.assignedProfessors().length).toBe(1);
    expect(delayedComp.assignedProfessors()[0].id).toBe('prof-user-delayed');
    expect(delayedComp.assignedProfessors()[0].name).toBe('María Gómez');
  });
});
