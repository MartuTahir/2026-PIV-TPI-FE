import { HttpResourceRef } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';

import { ToastService } from '@2026-p4-fe/ui';

import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import {
  AssignParticipantGroupRequest,
  ChangeParticipantRoleRequest,
  CohortParticipant,
  CohortParticipantPageResponse,
} from '../../data-access/cohort-participant.models';
import { CohortParticipantsService } from '../../data-access/cohort-participants.service';
import { CoursesService } from '../../data-access/courses.service';
import { EnrollmentPageResponse } from '../../data-access/enrollment.models';
import { CourseCohortProfessorPageResponse } from '../../data-access/professor-assignment.models';
import { CohortRosterPageResponse } from '../../data-access/roster.models';
import { CohortParticipantsPageComponent } from './cohort-participants-page.component';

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
    ],
    page: 0,
    size: 10,
    pageSize: 10,
    total: 1,
    totalElements: 1,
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
      status: () => (this.loading() ? 'loading' : 'resolved'),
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

class MockCoursesService {
  readonly mockProfessorsData = signal<CourseCohortProfessorPageResponse>({
    content: [
      {
        id: 'ccp-1',
        courseCohortId: 'cohort-100',
        professorId: 'prof-1',
        rol: 'PROFESSOR',
        activo: true,
        createdAt: '2026-03-05T10:00:00Z',
      },
    ],
    page: 0,
    size: 20,
    totalElements: 1,
    totalPages: 1,
  });

  readonly loading = signal(false);
  readonly error = signal<unknown>(null);
  reloaded = false;

  listCourseCohortProfessors(): HttpResourceRef<CourseCohortProfessorPageResponse | undefined> {
    return {
      value: this.mockProfessorsData,
      isLoading: this.loading,
      error: this.error,
      status: () => (this.loading() ? 'loading' : 'resolved'),
      reload: () => {
        this.reloaded = true;
        return true;
      },
    } as unknown as HttpResourceRef<CourseCohortProfessorPageResponse | undefined>;
  }

  readonly mockRosterData = signal<CohortRosterPageResponse>({
    content: [],
    page: 0,
    size: 20,
    totalElements: 0,
    totalPages: 0,
  });

  getCohortRosterResource(): HttpResourceRef<CohortRosterPageResponse | undefined> {
    return {
      value: this.mockRosterData,
      isLoading: signal(false),
      error: signal(null),
      status: () => 'resolved',
      reload: () => true,
    } as unknown as HttpResourceRef<CohortRosterPageResponse | undefined>;
  }

  readonly mockEnrollmentsData = signal<EnrollmentPageResponse>({
    content: [],
    page: 0,
    size: 20,
    totalElements: 0,
    totalPages: 0,
  });

  getCohortEnrollmentsResource(): HttpResourceRef<EnrollmentPageResponse | undefined> {
    return {
      value: this.mockEnrollmentsData,
      isLoading: signal(false),
      error: signal(null),
      status: () => 'resolved',
      reload: () => true,
    } as unknown as HttpResourceRef<EnrollmentPageResponse | undefined>;
  }

  getProfessors(): Observable<{ id: string; name: string; email?: string; role?: string }[]> {
    return of([
      {
        id: 'prof-1',
        name: 'Mario Santos',
        email: 'santos@utn.edu.ar',
        role: 'teacher',
      },
    ]);
  }

  lastInviteProfessorCall: { cohortId: string; req: unknown } | null = null;
  inviteProfessor(cohortId: string, req: unknown): Observable<unknown> {
    this.lastInviteProfessorCall = { cohortId, req };
    return of({
      id: 'ccp-1',
      courseCohortId: cohortId,
      professorId: 'prof-1',
      rol: 'PROFESSOR',
      activo: true,
      createdAt: '2026-03-05T10:00:00Z',
    });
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
  let toastService: MockToastService;

  beforeEach(async () => {
    participantsService = new MockCohortParticipantsService();
    coursesService = new MockCoursesService();
    toastService = new MockToastService();

    await TestBed.configureTestingModule({
      imports: [CohortParticipantsPageComponent],
      providers: [
        { provide: CohortParticipantsService, useValue: participantsService },
        { provide: CoursesService, useValue: coursesService },
        { provide: ToastService, useValue: toastService },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: { get: (): string => 'cohort-100' },
            },
            parent: {
              snapshot: { paramMap: { get: (): string => 'cohort-100' } },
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

  it('unifies students and assigned cohort professors with user metadata', () => {
    const element = fixture.nativeElement as HTMLElement;
    const text = element.textContent ?? '';

    // Student from participants API
    expect(text).toContain('Román Riquelme');
    expect(text).toContain('roman@utn.edu.ar');

    // Professor synthesized and enriched from coursesService + user directory
    expect(text).toContain('Mario Santos');
    expect(text).toContain('santos@utn.edu.ar');

    expect(component.combinedParticipants().length).toBe(2);
  });

  it('renders professors even when API participants list is completely empty', () => {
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
    expect(participants.length).toBe(1);
    expect(participants[0].fullName).toBe('Mario Santos');
    expect(participants[0].role).toBe('PROFESSOR');
  });

  it('unifies roster students and professors when API participants endpoint is unavailable or empty', () => {
    participantsService.mockData.set({
      content: [],
      page: 0,
      size: 10,
      pageSize: 10,
      total: 0,
      totalElements: 0,
      totalPages: 0,
    });
    coursesService.mockRosterData.set({
      content: [
        {
          studentNumber: '556677',
          firstName: 'Clara',
          lastName: 'Oswald',
          institutionalEmail: 'clara@alumnos.utn.edu.ar',
        },
      ],
      page: 0,
      size: 20,
      totalElements: 1,
      totalPages: 1,
    });
    fixture.detectChanges();

    const participants = component.combinedParticipants();
    expect(participants.length).toBe(2);
    const student = participants.find(p => p.role === 'STUDENT');
    const professor = participants.find(p => p.role === 'PROFESSOR');

    expect(student).toBeDefined();
    expect(student?.fullName).toBe('Clara Oswald');
    expect(student?.studentNumber).toBe('556677');
    expect(professor).toBeDefined();
    expect(professor?.fullName).toBe('Mario Santos');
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

  it('updates professor role via inviteProfessor when participant is a cohort professor', () => {
    const professor = component.combinedParticipants().find(p => p.role === 'PROFESSOR')!;
    component.openRoleModal(professor);
    component.selectedNewRole.set('PROFESSOR_READ_ONLY');

    component.saveRoleChange();

    expect(coursesService.lastInviteProfessorCall).toEqual({
      cohortId: 'cohort-100',
      req: {
        professorId: 'prof-1',
        rol: 'PROFESSOR_READ_ONLY',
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
});
