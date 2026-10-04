import { HttpResourceRef } from '@angular/common/http';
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
import { CohortParticipantsPageComponent } from './cohort-participants-page.component';

class MockCohortParticipantsService {
  mockData: CohortParticipantPageResponse = {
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
        lastConnectionDatetime: new Date().toISOString(),
      },
    ],
    page: 0,
    size: 10,
    pageSize: 10,
    total: 1,
    totalElements: 1,
    totalPages: 1,
  };

  loading = false;
  error: unknown = null;
  reloaded = false;

  getCohortParticipantsResource(): HttpResourceRef<CohortParticipantPageResponse | undefined> {
    return {
      value: () => this.mockData,
      isLoading: () => this.loading,
      error: () => this.error,
      status: () => (this.loading ? 'loading' : 'resolved'),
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
  let toastService: MockToastService;

  beforeEach(async () => {
    participantsService = new MockCohortParticipantsService();
    toastService = new MockToastService();

    await TestBed.configureTestingModule({
      imports: [CohortParticipantsPageComponent],
      providers: [
        { provide: CohortParticipantsService, useValue: participantsService },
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
            cohort: (): { id: string; name: string } => ({
              id: 'cohort-100',
              name: 'Cohorte 2026',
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

  it('renders participant table with loaded data', () => {
    const element = fixture.nativeElement as HTMLElement;
    const table = element.querySelector('app-cohort-participants-table');
    expect(table).not.toBeNull();
    expect(element.textContent).toContain('Román Riquelme');
    expect(element.textContent).toContain('roman@utn.edu.ar');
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
  });

  it('updates roleFilter and resets page on filter select change', () => {
    const element = fixture.nativeElement as HTMLElement;
    const roleSelect = element.querySelector<HTMLSelectElement>('#role-filter');
    expect(roleSelect).not.toBeNull();
    if (roleSelect) {
      roleSelect.value = 'STUDENT';
      roleSelect.dispatchEvent(new Event('change'));
      fixture.detectChanges();
    }

    expect(component.roleFilter()).toBe('STUDENT');
    expect(component.page()).toBe(0);
  });

  it('opens and closes role change modal', () => {
    const participant = participantsService.mockData.content[0];
    component.openRoleModal(participant);
    fixture.detectChanges();

    expect(component.editingRoleParticipant()).toBe(participant);
    expect(component.selectedNewRole()).toBe('STUDENT');

    component.closeRoleModal();
    fixture.detectChanges();
    expect(component.editingRoleParticipant()).toBeNull();
  });

  it('saves role change successfully and shows toast', () => {
    const participant = participantsService.mockData.content[0];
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

  it('handles role change failure gracefully', () => {
    const participant = participantsService.mockData.content[0];
    component.openRoleModal(participant);
    participantsService.failRole = true;

    component.saveRoleChange();
    fixture.detectChanges();

    expect(component.actionError()).toContain('Error al modificar rol');
    expect(component.editingRoleParticipant()).not.toBeNull();
  });

  it('opens and closes group assignment modal', () => {
    const participant = participantsService.mockData.content[0];
    component.openGroupModal(participant);
    fixture.detectChanges();

    expect(component.editingGroupParticipant()).toBe(participant);
    expect(component.newGroupId()).toBe('g-1');

    component.closeGroupModal();
    fixture.detectChanges();
    expect(component.editingGroupParticipant()).toBeNull();
  });

  it('saves group assignment successfully and shows toast', () => {
    const participant = participantsService.mockData.content[0];
    component.openGroupModal(participant);
    component.newGroupId.set('g-99');

    component.saveGroupAssignment();

    expect(participantsService.lastGroupCall).toEqual({
      cohortId: 'cohort-100',
      participantId: 'part-1',
      req: { cohortGroupId: 'g-99' },
    });
    expect(toastService.lastMessage).toContain('Grupo actualizado correctamente');
    expect(component.editingGroupParticipant()).toBeNull();
  });
});
