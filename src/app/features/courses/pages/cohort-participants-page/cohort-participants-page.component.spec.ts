import { HttpResourceRef } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';

import { GenericEmptyState, ToastService } from '@2026-p4-fe/ui';

import { BLOB_SAVER } from '../../data-access/blob-saver';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import {
  AssignParticipantGroupRequest,
  ChangeParticipantRoleRequest,
  CohortParticipant,
  CohortParticipantPageResponse,
} from '../../data-access/cohort-participant.models';
import { CohortParticipantsService } from '../../data-access/cohort-participants.service';
import { CoursesService } from '../../data-access/courses.service';
import { CsvImportResult, CSV_TEMPLATE_FILE_NAME } from '../../data-access/csv-import.models';
import { CsvImportService } from '../../data-access/csv-import.service';
import { EnrollmentPageResponse, EnrollmentResponse } from '../../data-access/enrollment.models';
import {
  ManualEnrollmentRequest,
  ManualEnrollmentResult,
} from '../../data-access/roster-upload.models';
import { RosterUploadService } from '../../data-access/roster-upload.service';
import { CohortParticipantsPageComponent } from './cohort-participants-page.component';

class MockCoursesService {
  readonly enrollmentsData = signal<EnrollmentPageResponse>({
    content: [
      {
        id: 'enr-1',
        courseCohortId: 'cohort-100',
        studentId: 'stud-1',
        studentNumber: '12345',
        status: 'PENDING',
        enrollmentType: 'REGULAR',
        active: true,
        createdAt: '2026-03-01T10:00:00Z',
      },
    ],
    page: 0,
    size: 10,
    totalElements: 1,
    totalPages: 1,
  });

  readonly enrollmentsLoading = signal(false);
  readonly enrollmentsError = signal<unknown>(null);
  exportCalled = false;
  lastApproved?: { id: string; reason: string };
  lastRejected?: { id: string; reason: string };
  reloaded = false;

  getCohortEnrollmentsResource(): HttpResourceRef<EnrollmentPageResponse | undefined> {
    return {
      value: this.enrollmentsData,
      isLoading: this.enrollmentsLoading,
      error: this.enrollmentsError,
      status: () =>
        this.enrollmentsLoading() ? 'loading' : this.enrollmentsError() ? 'error' : 'resolved',
      reload: () => {
        this.reloaded = true;
        return true;
      },
    } as unknown as HttpResourceRef<EnrollmentPageResponse | undefined>;
  }

  exportCohortRosterCsv(_cohortId: string): Observable<Blob> {
    this.exportCalled = true;
    return of(new Blob(['studentNumber,email\n12345,test@utn.edu.ar'], { type: 'text/csv' }));
  }

  approveEnrollmentException(enrollmentId: string, reason: string): Observable<EnrollmentResponse> {
    this.lastApproved = { id: enrollmentId, reason };
    return of({
      id: enrollmentId,
      courseCohortId: 'cohort-100',
      studentId: 'stud-1',
      status: 'VALIDATED',
      enrollmentType: 'REGULAR',
      active: true,
      createdAt: '2026-03-01T10:00:00Z',
    });
  }

  rejectEnrollment(enrollmentId: string, reason: string): Observable<EnrollmentResponse> {
    this.lastRejected = { id: enrollmentId, reason };
    return of({
      id: enrollmentId,
      courseCohortId: 'cohort-100',
      studentId: 'stud-1',
      status: 'REJECTED',
      enrollmentType: 'REGULAR',
      active: false,
      createdAt: '2026-03-01T10:00:00Z',
    });
  }
}

class MockCsvImportService {
  downloadTemplateCalled = false;
  lastImportedFile?: File;

  downloadTemplate(_cohortId: string): Observable<Blob> {
    this.downloadTemplateCalled = true;
    return of(new Blob(['studentNumber,email'], { type: 'text/csv' }));
  }

  importRoster(_cohortId: string, file: File): Observable<CsvImportResult> {
    this.lastImportedFile = file;
    return of({
      processedCount: 10,
      addedCount: 8,
      duplicateCount: 2,
      duplicatesCount: 2,
      rejectedCount: 0,
      errors: [],
    });
  }
}

class MockRosterUploadService {
  lastManualEmail = '';
  lastImportedFile?: File;

  enrollManually(
    _cohortId: string,
    payload: ManualEnrollmentRequest,
  ): Observable<ManualEnrollmentResult> {
    this.lastManualEmail = payload.institutionalEmail;
    return of({
      processedCount: 1,
      addedCount: 1,
      duplicateCount: 0,
      rejectedCount: 0,
      errors: [],
    });
  }

  importCsv(_cohortId: string, file: File): Observable<CsvImportResult> {
    this.lastImportedFile = file;
    return of({
      processedCount: 10,
      addedCount: 8,
      duplicateCount: 2,
      duplicatesCount: 2,
      rejectedCount: 0,
      errors: [],
    });
  }
}

class MockCohortParticipantsService {
  readonly mockData = signal<CohortParticipantPageResponse>({
    content: [
      {
        id: 'part-1',
        userId: 'u-1',
        fullName: 'Román Riquelme',
        email: 'roman@utn.edu.ar',
        role: 'STUDENT',
        status: 'VALIDATED',
        groupId: 'g-1',
        groupName: 'Grupo Alpha',
        lastConnectionDatetime: '2026-03-15T12:00:00Z',
        enrolledDatetime: '2026-03-01T08:00:00Z',
      },
      {
        id: 'part-2',
        userId: 'u-2',
        fullName: 'Mario Santos',
        email: 'santos@utn.edu.ar',
        role: 'PROFESSOR',
        status: 'ACTIVE',
        groupId: null,
        groupName: null,
        lastConnectionDatetime: null,
        enrolledDatetime: '2026-03-05T10:00:00Z',
      },
    ],
    page: 0,
    size: 10,
    pageSize: 10,
    total: 2,
    totalElements: 2,
    totalPages: 1,
  });

  readonly loading = signal(false);
  readonly error = signal<unknown>(null);
  reloaded = false;

  getCohortParticipantsResource(): HttpResourceRef<CohortParticipantPageResponse | undefined> {
    return {
      value: this.mockData,
      isLoading: this.loading,
      error: this.error,
      status: () => (this.loading() ? 'loading' : this.error() ? 'error' : 'resolved'),
      reload: () => {
        this.reloaded = true;
        return true;
      },
    } as unknown as HttpResourceRef<CohortParticipantPageResponse | undefined>;
  }

  lastRoleCall?: { cohortId: string; participantId: string; req: ChangeParticipantRoleRequest };
  lastGroupCall?: { cohortId: string; participantId: string; req: AssignParticipantGroupRequest };
  failRole = false;

  changeParticipantRole(
    cohortId: string,
    participantId: string,
    req: ChangeParticipantRoleRequest,
  ): Observable<CohortParticipant> {
    this.lastRoleCall = { cohortId, participantId, req };
    if (this.failRole) {
      return throwError(() => new Error('Error al modificar rol'));
    }
    return of({ id: 'part-1', role: 'PROFESSOR' } as CohortParticipant);
  }

  assignParticipantGroup(
    cohortId: string,
    participantId: string,
    req: AssignParticipantGroupRequest,
  ): Observable<CohortParticipant> {
    this.lastGroupCall = { cohortId, participantId, req };
    return of({ id: 'part-1', groupId: 'g-2' } as CohortParticipant);
  }
}

class MockToastService {
  lastMessage = '';
  show(message: string): string {
    this.lastMessage = message;
    return 'toast-1';
  }
}

describe('CohortParticipantsPageComponent', () => {
  let fixture: ComponentFixture<CohortParticipantsPageComponent>;
  let component: CohortParticipantsPageComponent;
  let participantsService: MockCohortParticipantsService;
  let coursesService: MockCoursesService;
  let csvImportService: MockCsvImportService;
  let toastService: MockToastService;
  let savedBlobs: { blob: Blob; filename: string }[] = [];

  beforeEach(async () => {
    participantsService = new MockCohortParticipantsService();
    coursesService = new MockCoursesService();
    csvImportService = new MockCsvImportService();
    toastService = new MockToastService();
    savedBlobs = [];
    const mockBlobSaver = (blob: Blob, filename: string): void => {
      savedBlobs.push({ blob, filename });
    };

    await TestBed.configureTestingModule({
      imports: [CohortParticipantsPageComponent],
      providers: [
        { provide: CohortParticipantsService, useValue: participantsService },
        { provide: CoursesService, useValue: coursesService },
        { provide: CsvImportService, useValue: csvImportService },
        { provide: RosterUploadService, useValue: new MockRosterUploadService() },
        { provide: BLOB_SAVER, useValue: mockBlobSaver },
        { provide: ToastService, useValue: toastService },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap({ cohortId: 'cohort-100' })),
            snapshot: {
              paramMap: convertToParamMap({ cohortId: 'cohort-100' }),
            },
            parent: {
              paramMap: of(convertToParamMap({ cohortId: 'cohort-100' })),
              snapshot: { paramMap: convertToParamMap({ cohortId: 'cohort-100' }) },
            },
          },
        },
        {
          provide: CohortContextFacade,
          useValue: {
            cohort: (): { id: string; name: string; professorId?: string } => ({
              id: 'cohort-100',
              name: 'Cohorte 2026',
              professorId: 'prof-1',
            }),
            canWrite: signal(true),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CohortParticipantsPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('renders page header and subtitle', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.page-title')?.textContent).toContain(
      'Participantes de la Cohorte',
    );
  });

  it('resolves effective cohort ID from route/facade', () => {
    expect(component.effectiveCohortId()).toBe('cohort-100');
  });

  it('displays students and professors from participants endpoint', () => {
    const element = fixture.nativeElement as HTMLElement;
    const text = element.textContent ?? '';

    // Student from participants API
    expect(text).toContain('Román Riquelme');
    expect(text).toContain('roman@utn.edu.ar');

    // Professor from participants API
    expect(text).toContain('Mario Santos');
    expect(text).toContain('santos@utn.edu.ar');

    expect(component.combinedParticipants().length).toBe(2);
  });

  it('handles empty participants list gracefully', () => {
    participantsService.mockData.set({
      content: [],
      page: 0,
      size: 10,
      pageSize: 10,
      total: 0,
      totalElements: 0,
      totalPages: 0,
    });
    fixture.detectChanges();

    const participants = component.combinedParticipants();
    expect(participants.length).toBe(0);
  });

  it('updates searchTerm and resets page on search input', () => {
    const element = fixture.nativeElement as HTMLElement;
    const searchInput = element.querySelector<HTMLInputElement>('#participant-search');
    expect(searchInput).not.toBeNull();
    if (searchInput) {
      searchInput.value = 'Riquelme';
      searchInput.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    }

    expect(component.searchTerm()).toBe('Riquelme');
    expect(component.page()).toBe(0);
    expect(component.filteredParticipants().length).toBe(1);
    expect(component.filteredParticipants()[0].fullName).toBe('Román Riquelme');
  });

  it('filters participants by role', () => {
    component.roleFilter.set('PROFESSOR');
    fixture.detectChanges();

    const filtered = component.filteredParticipants();
    expect(filtered.length).toBe(1);
    expect(filtered[0].role).toBe('PROFESSOR');
    expect(filtered[0].fullName).toBe('Mario Santos');
  });

  it('filters participants by group', () => {
    // Both participants: one in 'Grupo Alpha', one with no group
    expect(component.availableGroups()).toEqual(['Grupo Alpha']);

    // Filter by specific group
    component.groupFilter.set('Grupo Alpha');
    fixture.detectChanges();
    expect(component.filteredParticipants().length).toBe(1);
    expect(component.filteredParticipants()[0].groupName).toBe('Grupo Alpha');

    // Filter by UNASSIGNED
    component.groupFilter.set('UNASSIGNED');
    fixture.detectChanges();
    expect(component.filteredParticipants().length).toBe(1);
    expect(component.filteredParticipants()[0].fullName).toBe('Mario Santos');
  });

  it('toggles filter menu popover and accordion sections', () => {
    expect(component.isFilterMenuOpen()).toBe(false);
    component.toggleFilterMenu();
    expect(component.isFilterMenuOpen()).toBe(true);

    // Accordion section toggling
    expect(component.expandedSection()).toBe('role');
    component.toggleSection('group');
    expect(component.expandedSection()).toBe('group');
    component.toggleSection('group');
    expect(component.expandedSection()).toBeNull();

    component.closeFilterMenu();
    expect(component.isFilterMenuOpen()).toBe(false);
  });

  it('selects role and group from filter menu and clears them', () => {
    component.selectRole('PROFESSOR');
    fixture.detectChanges();
    expect(component.roleFilter()).toBe('PROFESSOR');
    expect(component.activeFiltersCount()).toBe(1);
    expect(component.filteredParticipants().length).toBe(1);
    expect(component.filteredParticipants()[0].fullName).toBe('Mario Santos');

    component.selectGroup('Grupo Alpha');
    fixture.detectChanges();
    expect(component.groupFilter()).toBe('Grupo Alpha');
    expect(component.activeFiltersCount()).toBe(2);

    // Reset filters
    component.clearAllFilters();
    fixture.detectChanges();
    expect(component.roleFilter()).toBe('');
    expect(component.groupFilter()).toBe('');
    expect(component.activeFiltersCount()).toBe(0);
    expect(component.filteredParticipants().length).toBe(2);
  });

  it('sorts participants by last connection date', () => {
    // Román Riquelme has 2026-03-15, Mario Santos has null
    component.sortBy.set('NEWEST_CONNECTION');
    fixture.detectChanges();
    let sorted = component.filteredParticipants();
    expect(sorted[0].fullName).toBe('Román Riquelme');

    component.sortBy.set('OLDEST_CONNECTION');
    fixture.detectChanges();
    sorted = component.filteredParticipants();
    expect(sorted[0].fullName).toBe('Román Riquelme');
  });

  it('toggles sort menu popover and selects sort option', () => {
    expect(component.isSortMenuOpen()).toBe(false);
    component.toggleSortMenu();
    expect(component.isSortMenuOpen()).toBe(true);

    // Opening filter menu closes sort menu
    component.toggleFilterMenu();
    expect(component.isFilterMenuOpen()).toBe(true);
    expect(component.isSortMenuOpen()).toBe(false);

    // Opening sort menu closes filter menu
    component.toggleSortMenu();
    expect(component.isSortMenuOpen()).toBe(true);
    expect(component.isFilterMenuOpen()).toBe(false);

    // Selecting a sort option sets sortBy and closes sort menu
    component.selectSort('NEWEST_CONNECTION');
    expect(component.sortBy()).toBe('NEWEST_CONNECTION');
    expect(component.isSortMenuOpen()).toBe(false);

    // Toggling sort menu again and closing
    component.toggleSortMenu();
    expect(component.isSortMenuOpen()).toBe(true);
    component.closeSortMenu();
    expect(component.isSortMenuOpen()).toBe(false);
  });

  it('opens and closes role change modal', () => {
    const participant = component.combinedParticipants()[0];
    component.openRoleModal(participant);
    fixture.detectChanges();

    expect(component.editingRoleParticipant()).toBe(participant);
    expect(component.selectedNewRole()).toBe('STUDENT');

    component.closeRoleModal();
    fixture.detectChanges();
    expect(component.editingRoleParticipant()).toBeNull();
  });

  it('saves role change successfully and shows toast', () => {
    const participant = component.combinedParticipants()[0];
    component.openRoleModal(participant);
    component.selectedNewRole.set('PROFESSOR');

    component.saveRoleChange();

    expect(participantsService.lastRoleCall).toEqual({
      cohortId: 'cohort-100',
      participantId: 'part-1',
      req: { newRole: 'PROFESSOR' },
    });
    expect(toastService.lastMessage).toContain('Rol actualizado correctamente');
    expect(participantsService.reloaded).toBe(true);
    expect(component.editingRoleParticipant()).toBeNull();
  });

  it('updates participant role via changeParticipantRole', () => {
    const professor = component.combinedParticipants().find(p => p.role === 'PROFESSOR')!;
    component.openRoleModal(professor);
    component.selectedNewRole.set('PROFESSOR_READ_ONLY');

    component.saveRoleChange();

    expect(participantsService.lastRoleCall).toEqual({
      cohortId: 'cohort-100',
      participantId: 'part-2',
      req: {
        newRole: 'PROFESSOR_READ_ONLY',
      },
    });
    expect(toastService.lastMessage).toContain('Rol actualizado correctamente');
    expect(component.editingRoleParticipant()).toBeNull();
  });

  it('handles role change failure gracefully', () => {
    const participant = component.combinedParticipants()[0];
    component.openRoleModal(participant);
    participantsService.failRole = true;

    component.saveRoleChange();
    fixture.detectChanges();

    expect(component.actionError()).toContain('Error al modificar rol');
    expect(component.editingRoleParticipant()).not.toBeNull();
  });

  it('opens and closes group assignment modal', () => {
    const participant = component.combinedParticipants()[0];
    component.openGroupModal(participant);
    fixture.detectChanges();

    expect(component.editingGroupParticipant()).toBe(participant);
    expect(component.newGroupId()).toBe('Grupo Alpha');

    component.closeGroupModal();
    fixture.detectChanges();
    expect(component.editingGroupParticipant()).toBeNull();
  });

  it('saves group assignment successfully and shows toast', () => {
    const participant = component.combinedParticipants()[0];
    component.openGroupModal(participant);
    component.newGroupId.set('Grupo Beta');

    component.saveGroupAssignment();

    expect(participantsService.lastGroupCall).toEqual({
      cohortId: 'cohort-100',
      participantId: 'part-1',
      req: { cohortGroupId: 'Grupo Beta' },
    });
    expect(toastService.lastMessage).toContain('Grupo actualizado correctamente');
    expect(component.editingGroupParticipant()).toBeNull();
  });

  it('renders GenericSpinner when participantsResource is loading (CA-4)', () => {
    participantsService.loading.set(true);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const spinner = compiled.querySelector('generic-spinner');
    expect(spinner).not.toBeNull();
    expect(spinner?.getAttribute('label')).toContain('Cargando nómina de participantes...');
  });

  it('renders GenericEmptyState when participants query fails (CA-4)', () => {
    participantsService.mockData.set({
      content: [],
      page: 0,
      size: 10,
      pageSize: 10,
      total: 0,
      totalElements: 0,
      totalPages: 0,
    });
    participantsService.error.set(new Error('Network failure'));
    fixture.detectChanges();

    const emptyState = fixture.debugElement.query(By.directive(GenericEmptyState));
    expect(emptyState).not.toBeNull();
    const element = emptyState.nativeElement as HTMLElement;
    expect(element.textContent).toContain('No se pudieron cargar los participantes');
  });

  it('displays GenericEmptyState indicating no registered participants for empty cohort (BDD Escenario 3)', () => {
    participantsService.mockData.set({
      content: [],
      page: 0,
      size: 10,
      pageSize: 10,
      total: 0,
      totalElements: 0,
      totalPages: 0,
    });
    fixture.detectChanges();

    const emptyState = fixture.debugElement.query(By.directive(GenericEmptyState));
    expect(emptyState).not.toBeNull();
    const element = emptyState.nativeElement as HTMLElement;
    expect(element.textContent).toContain('No hay participantes');
    expect(element.textContent).toContain('No hay participantes registrados en esta cohorte.');
  });

  it('updates active page and paginates participants reactively on onPageChange (CA-2 / CA-3)', () => {
    const items: CohortParticipant[] = Array.from({ length: 15 }, (_, i) => ({
      id: `part-${i}`,
      userId: `u-${i}`,
      fullName: `Participante ${i}`,
      email: `part${i}@utn.edu.ar`,
      role: 'STUDENT',
      status: 'VALIDATED',
      groupId: null,
      groupName: null,
      lastConnectionDatetime: null,
      enrolledDatetime: '2026-03-01T08:00:00Z',
    }));

    participantsService.mockData.set({
      content: items,
      page: 0,
      size: 15,
      pageSize: 15,
      total: 15,
      totalElements: 15,
      totalPages: 2,
    });
    fixture.detectChanges();

    expect(component.totalPages()).toBe(2);
    expect(component.page()).toBe(0);
    expect(component.paginatedParticipants().length).toBe(10);
    expect(component.paginatedParticipants()[0].fullName).toBe('Participante 0');

    component.onPageChange(1);
    fixture.detectChanges();

    expect(component.page()).toBe(1);
    expect(component.paginatedParticipants().length).toBe(5);
    expect(component.paginatedParticipants()[0].fullName).toBe('Participante 10');
  });

  it('renders a cohort response with 5 participants (3 students, 1 professor, 1 observer) in the table (Handoff cohorte 7926fe83)', () => {
    const fiveParticipants: CohortParticipant[] = [
      {
        id: 'std-1',
        userId: 'usr-1',
        firstName: 'Juan',
        lastName: 'Pérez',
        fullName: 'Juan Pérez',
        email: 'juan.perez@utn.edu.ar',
        role: 'STUDENT',
        status: 'VALIDATED',
        groupId: 'grp-alpha',
        groupName: 'Grupo Alpha',
        lastConnectionDatetime: '2026-03-20T10:00:00Z',
        enrolledDatetime: '2026-03-01T08:00:00Z',
      },
      {
        id: 'std-2',
        userId: 'usr-2',
        firstName: 'María',
        lastName: 'Gómez',
        fullName: 'María Gómez',
        email: 'maria.gomez@utn.edu.ar',
        role: 'STUDENT',
        status: 'VALIDATED',
        groupId: 'grp-beta',
        groupName: 'Grupo Beta',
        lastConnectionDatetime: '2026-03-21T15:30:00Z',
        enrolledDatetime: '2026-03-02T09:00:00Z',
      },
      {
        id: 'std-3',
        userId: 'usr-3',
        firstName: 'Carlos',
        lastName: 'López',
        fullName: 'Carlos López',
        email: 'carlos.lopez@utn.edu.ar',
        role: 'STUDENT',
        status: 'VALIDATED',
        groupId: null,
        groupName: null,
        lastConnectionDatetime: null,
        enrolledDatetime: '2026-03-03T11:00:00Z',
      },
      {
        id: 'prof-1',
        userId: 'usr-4',
        firstName: 'Alberto',
        lastName: 'Profesor',
        fullName: 'Alberto Profesor',
        email: 'alberto.profesor@utn.edu.ar',
        role: 'PROFESSOR',
        status: 'ACTIVE',
        groupId: null,
        groupName: null,
        lastConnectionDatetime: '2026-03-22T08:00:00Z',
        enrolledDatetime: '2026-02-15T08:00:00Z',
      },
      {
        id: 'prof-2',
        userId: 'usr-5',
        firstName: 'Lucía',
        lastName: 'Observadora',
        fullName: 'Lucía Observadora',
        email: 'lucia.obs@utn.edu.ar',
        role: 'PROFESSOR_READ_ONLY',
        status: 'ACTIVE',
        groupId: null,
        groupName: null,
        lastConnectionDatetime: '2026-03-22T09:00:00Z',
        enrolledDatetime: '2026-02-16T08:00:00Z',
      },
    ];

    participantsService.mockData.set({
      content: fiveParticipants,
      page: 0,
      size: 100,
      pageSize: 100,
      total: 5,
      totalElements: 5,
      totalPages: 1,
    });
    fixture.detectChanges();

    expect(component.combinedParticipants().length).toBe(5);
    expect(component.filteredParticipants().length).toBe(5);
    expect(component.paginatedParticipants().length).toBe(5);

    const compiled = fixture.nativeElement as HTMLElement;
    const rows = compiled.querySelectorAll('.participant-row');
    expect(rows.length).toBe(5);
    expect(compiled.textContent).toContain('Juan Pérez');
    expect(compiled.textContent).toContain('María Gómez');
    expect(compiled.textContent).toContain('Carlos López');
    expect(compiled.textContent).toContain('Alberto Profesor');
    expect(compiled.textContent).toContain('Lucía Observadora');
  });

  it('differentiates an authentication error (401) from an empty cohort response', () => {
    // 1. Authentication failure (401 Unauthorized)
    participantsService.mockData.set({
      content: [],
      page: 0,
      size: 10,
      pageSize: 10,
      total: 0,
      totalElements: 0,
      totalPages: 0,
    });
    participantsService.error.set({ status: 401, message: 'Unauthorized' });
    fixture.detectChanges();

    expect(component.hasError()).toBe(true);
    expect(component.errorTitle()).toBe('Acceso no autorizado');
    expect(component.errorMessage()).toContain('Tu sesión expiró o no estás autenticado');

    let emptyState = fixture.debugElement.query(By.directive(GenericEmptyState));
    expect(emptyState).not.toBeNull();
    const errorEl = emptyState.nativeElement as HTMLElement;
    expect(errorEl.textContent).toContain('Acceso no autorizado');

    // 2. Clear error -> legitimate empty cohort response (200 with 0 elements)
    participantsService.error.set(null);
    fixture.detectChanges();

    expect(component.hasError()).toBe(false);
    emptyState = fixture.debugElement.query(By.directive(GenericEmptyState));
    expect(emptyState).not.toBeNull();
    const emptyEl = emptyState.nativeElement as HTMLElement;
    expect(emptyEl.textContent).toContain('No hay participantes');
    expect(emptyEl.textContent).toContain('No hay participantes registrados en esta cohorte.');
  });

  it('reevaluates effectiveCohortId when cohortId input or facade resolves asynchronously', () => {
    expect(component.effectiveCohortId()).toBe('cohort-100');

    fixture.componentRef.setInput('cohortId', '7926fe83-ab14-40b7-b146-63724c7f1586');
    fixture.detectChanges();

    expect(component.effectiveCohortId()).toBe('7926fe83-ab14-40b7-b146-63724c7f1586');
  });

  it('updates participant role directly via onDirectRoleChange', () => {
    const participant = component.combinedParticipants()[0];

    component.onDirectRoleChange({
      participant,
      newRole: 'PROFESSOR',
    });

    expect(participantsService.lastRoleCall).toEqual({
      cohortId: 'cohort-100',
      participantId: 'part-1',
      req: { newRole: 'PROFESSOR' },
    });
    expect(toastService.lastMessage).toContain('Rol actualizado correctamente');
    expect(participantsService.reloaded).toBe(true);
  });

  it('updates participant group directly via onDirectGroupChange', () => {
    const participant = component.combinedParticipants()[0];

    component.onDirectGroupChange({
      participant,
      newGroupId: 'Grupo Gamma',
    });

    expect(participantsService.lastGroupCall).toEqual({
      cohortId: 'cohort-100',
      participantId: 'part-1',
      req: { cohortGroupId: 'Grupo Gamma' },
    });
    expect(toastService.lastMessage).toContain('Grupo actualizado correctamente');
    expect(participantsService.reloaded).toBe(true);
  });

  it('renders segmented view tabs for participants and requests with badge', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const viewTabs = compiled.querySelector('.view-tabs');
    expect(viewTabs).toBeTruthy();
    expect(viewTabs?.textContent).toContain('Participantes');
    expect(viewTabs?.textContent).toContain('Solicitudes');
    expect(component.pendingRequestsCount()).toBe(1);
  });

  it('switches between participants and requests view tabs', () => {
    expect(component.activeViewTab()).toBe('participants');

    component.selectViewTab('requests');
    fixture.detectChanges();

    expect(component.activeViewTab()).toBe('requests');
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.requests-section')).toBeTruthy();
  });

  it('exports cohort roster to CSV when exportCsv is called', () => {
    component.exportCsv();

    expect(coursesService.exportCalled).toBe(true);
    expect(savedBlobs.length).toBe(1);
    expect(savedBlobs[0].filename).toBe('participantes-cohorte-cohort-100.csv');
    expect(toastService.lastMessage).toContain('Padrón de participantes exportado correctamente');
  });

  it('opens and closes the CSV import modal', () => {
    expect(component.isImportModalOpen()).toBe(false);

    component.openImportModal();
    expect(component.isImportModalOpen()).toBe(true);

    component.closeImportModal();
    expect(component.isImportModalOpen()).toBe(false);
  });

  it('downloads CSV roster template via csvImportService', () => {
    component.downloadTemplate();

    expect(csvImportService.downloadTemplateCalled).toBe(true);
    expect(savedBlobs.length).toBe(1);
    expect(savedBlobs[0].filename).toBe(CSV_TEMPLATE_FILE_NAME);
  });

  it('submits CSV file and updates import result and reloads resource', () => {
    const fakeFile = new File(['12345,test@utn.edu.ar'], 'alumnos.csv', { type: 'text/csv' });
    component.submitRoster(fakeFile);

    expect(csvImportService.lastImportedFile).toBe(fakeFile);
    expect(component.importResult()?.processedCount).toBe(10);
    expect(component.isSummaryOpen()).toBe(true);
    expect(participantsService.reloaded).toBe(true);
  });

  it('opens decision modal and confirms approval with mandatory reason', () => {
    const request = coursesService.enrollmentsData().content[0];
    component.openDecision(request, 'approve');

    expect(component.activeDecisionRequest()).toBe(request);
    expect(component.decisionMode()).toBe('approve');

    component.confirmDecision(request, 'Aprobado por el titular');

    expect(coursesService.lastApproved).toEqual({
      id: 'enr-1',
      reason: 'Aprobado por el titular',
    });
    expect(toastService.lastMessage).toContain('Solicitud aprobada con éxito');
    expect(component.activeDecisionRequest()).toBeNull();
  });

  it('opens decision modal and confirms rejection with mandatory reason', () => {
    const request = coursesService.enrollmentsData().content[0];
    component.openDecision(request, 'reject');

    expect(component.activeDecisionRequest()).toBe(request);
    expect(component.decisionMode()).toBe('reject');

    component.confirmDecision(request, 'No cumple requisitos');

    expect(coursesService.lastRejected).toEqual({
      id: 'enr-1',
      reason: 'No cumple requisitos',
    });
    expect(toastService.lastMessage).toContain('Solicitud rechazada con éxito');
    expect(component.activeDecisionRequest()).toBeNull();
  });

  it('handles CSV upload completion by reloading resources and notifying with toast', () => {
    participantsService.reloaded = false;
    coursesService.reloaded = false;

    component.onUploadCompleted({
      channel: 'CSV',
      result: {
        processedCount: 5,
        addedCount: 5,
        duplicateCount: 0,
        duplicatesCount: 0,
        rejectedCount: 0,
        errors: [],
      },
    });

    expect(participantsService.reloaded).toBe(true);
    expect(coursesService.reloaded).toBe(true);
    expect(toastService.lastMessage).toContain('Padrón CSV procesado correctamente');
  });

  it('handles manual enrollment completion for newly added student', () => {
    participantsService.reloaded = false;
    coursesService.reloaded = false;

    component.onUploadCompleted({
      channel: 'MANUAL',
      email: 'juan@frc.utn.edu.ar',
      result: {
        processedCount: 1,
        addedCount: 1,
        duplicateCount: 0,
        rejectedCount: 0,
        errors: [],
      },
    });

    expect(participantsService.reloaded).toBe(true);
    expect(coursesService.reloaded).toBe(true);
    expect(toastService.lastMessage).toContain('Se agregó juan@frc.utn.edu.ar al padrón');
  });

  it('handles manual enrollment completion when student was already duplicate', () => {
    participantsService.reloaded = false;
    coursesService.reloaded = false;

    component.onUploadCompleted({
      channel: 'MANUAL',
      email: 'juan@frc.utn.edu.ar',
      result: {
        processedCount: 1,
        addedCount: 0,
        duplicateCount: 1,
        rejectedCount: 0,
        errors: [],
      },
    });

    expect(participantsService.reloaded).toBe(false);
    expect(toastService.lastMessage).toContain('juan@frc.utn.edu.ar ya estaba en el padrón');
  });
});
