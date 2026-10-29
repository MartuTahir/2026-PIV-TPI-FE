import { signal } from '@angular/core';
import type { CourseRoadmap } from '../../../roadmap/data-access/course-roadmaps/course-roadmaps.models';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CohortGroup } from '../../data-access/cohort-groups.models';
import { CohortGroupsService } from '../../data-access/cohort-groups.service';
import { CourseRoadmapsService } from '../../../roadmap/data-access/course-roadmaps/course-roadmaps.service';
import { CohortGroupsPageComponent } from './cohort-groups-page.component';

describe('CohortGroupsPageComponent', () => {
  let fixture: ComponentFixture<CohortGroupsPageComponent>;
  let component: CohortGroupsPageComponent;
  let serviceMock: {
    listGroups: ReturnType<typeof vi.fn>;
    listStudents: ReturnType<typeof vi.fn>;
    createGroup: ReturnType<typeof vi.fn>;
    updateGroup: ReturnType<typeof vi.fn>;
    deleteGroup: ReturnType<typeof vi.fn>;
    addStudentToGroup: ReturnType<typeof vi.fn>;
    removeStudentFromGroup: ReturnType<typeof vi.fn>;
  };
  let facadeMock: {
    cohort: ReturnType<typeof vi.fn>;
    canWrite: ReturnType<typeof vi.fn>;
  };
  let roadmapsResource: {
    value: ReturnType<typeof signal<CourseRoadmap[]>>;
    hasValue: () => boolean;
    reload: ReturnType<typeof vi.fn>;
  };

  const alfa: CohortGroup = { id: 'group-1', courseCohortId: 'cohort-1', name: 'Grupo Alfa' };
  const beta: CohortGroup = { id: 'group-2', courseCohortId: 'cohort-1', name: 'Grupo Beta' };
  const gamma: CohortGroup = { id: 'group-3', courseCohortId: 'cohort-1', name: 'Grupo Gamma' };
  const groupsValue = signal<CohortGroup[]>([]);
  const groupsError = signal<unknown>(null);
  const groupsLoading = signal(false);
  const studentsError = signal<unknown>(null);

  /** Like Angular's httpResource, `value()` throws while `error()` is set. */
  function throwingResource<T>(
    value: () => T,
    error: () => unknown,
    isLoading: () => boolean = () => false,
  ): Record<string, unknown> {
    return {
      value: (): T => {
        if (error()) throw new Error('Resource is currently in an error state');
        return value();
      },
      hasValue: (): boolean => !error(),
      isLoading,
      error,
      reload: vi.fn(),
    };
  }

  beforeEach(async () => {
    groupsValue.set([alfa, beta]);
    groupsError.set(null);
    groupsLoading.set(false);
    studentsError.set(null);
    serviceMock = {
      listGroups: vi.fn().mockReturnValue(
        throwingResource(
          () => groupsValue(),
          () => groupsError(),
          () => groupsLoading(),
        ),
      ),
      listStudents: vi.fn().mockReturnValue(
        throwingResource(
          () => ({ content: [], totalElements: 0, totalPages: 0 }),
          () => studentsError(),
        ),
      ),
      createGroup: vi
        .fn()
        .mockReturnValue(of({ id: 'group-3', courseCohortId: 'cohort-1', name: 'Grupo Gamma' })),
      updateGroup: vi
        .fn()
        .mockReturnValue(
          of({ id: 'group-1', courseCohortId: 'cohort-1', name: 'Alfa Renombrado' }),
        ),
      deleteGroup: vi.fn().mockReturnValue(of(undefined)),
      addStudentToGroup: vi.fn().mockReturnValue(of({})),
      removeStudentFromGroup: vi.fn().mockReturnValue(of({})),
    };

    facadeMock = {
      cohort: vi.fn().mockReturnValue({ id: 'cohort-1' }),
      canWrite: vi.fn().mockReturnValue(true),
    };
    roadmapsResource = {
      value: signal<CourseRoadmap[]>([
        {
          roadmapId: 'roadmap-1',
          courseId: 'cohort-1',
          name: 'Principal',
          isPrimary: true,
          progressScope: 'COURSE',
          archived: false,
          createdAt: '',
          visibleToAll: true,
        },
      ]),
      hasValue: (): boolean => true,
      reload: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [CohortGroupsPageComponent],
      providers: [
        provideSpanishI18n(),
        { provide: CohortGroupsService, useValue: serviceMock },
        { provide: CohortContextFacade, useValue: facadeMock },
        {
          provide: CourseRoadmapsService,
          useValue: { listResource: vi.fn(() => roadmapsResource) },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CohortGroupsPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('renders groups and selects first group by default', () => {
    expect(component.groups().length).toBe(2);
    expect(component.selectedGroupId()).toBe('group-1');
    // The page shows its own error state for both reads: no global toast.
    expect(serviceMock.listGroups.mock.calls[0][1]).toEqual({ quiet: true });
    expect(serviceMock.listStudents.mock.calls[0][3]).toEqual({ quiet: true });
  });

  it('lists the groups in the side navigator and marks the selected one', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const items = [
      ...compiled.querySelectorAll<HTMLButtonElement>('app-cohort-groups-navigator li button'),
    ];

    expect(items.map(item => item.querySelector('.group-name')?.textContent?.trim())).toEqual([
      'Grupo Alfa',
      'Grupo Beta',
    ]);
    expect(items.map(item => item.getAttribute('aria-current'))).toEqual(['true', null]);
    expect(compiled.querySelector('app-cohort-group-members-manager h3')?.textContent).toContain(
      'Grupo Alfa',
    );
  });

  it('selects a group from the sidebar and only updates the workspace', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    component.setSearch('ada');
    fixture.detectChanges();
    const beta = [
      ...compiled.querySelectorAll<HTMLButtonElement>('app-cohort-groups-navigator li button'),
    ].find(item => item.textContent?.includes('Grupo Beta'))!;

    beta.click();
    fixture.detectChanges();

    expect(component.selectedGroupId()).toBe('group-2');
    expect(component.search()).toBe('');
    expect(beta.getAttribute('aria-current')).toBe('true');
    expect(compiled.querySelectorAll('app-cohort-groups-navigator li').length).toBe(2);
    expect(compiled.querySelector('app-cohort-group-members-manager h3')?.textContent).toContain(
      'Grupo Beta',
    );
  });

  it('keeps the selected group when the groups reload and it still exists', () => {
    component.selectGroup('group-2');
    fixture.detectChanges();

    groupsValue.set([gamma, beta, alfa]);
    fixture.detectChanges();
    expect(component.selectedGroupId()).toBe('group-2');

    groupsValue.set([gamma, alfa]);
    fixture.detectChanges();
    expect(component.selectedGroupId()).toBe('group-3');
  });

  it('shows the member count of each group next to its name', () => {
    serviceMock.listStudents.mockReturnValue({
      hasValue: () => true,
      value: () => ({
        content: [
          {
            id: 'enrollment-1',
            fullName: 'Ada Lovelace',
            status: 'VALIDATED',
            groups: [{ id: 'group-2', courseCohortId: 'cohort-1', name: 'Grupo Beta' }],
          },
        ],
        totalElements: 1,
        totalPages: 1,
      }),
      isLoading: () => false,
      error: () => null,
      reload: vi.fn(),
    });
    fixture = TestBed.createComponent(CohortGroupsPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();

    expect(component.groupMemberCounts()).toEqual(
      new Map([
        ['group-1', 0],
        ['group-2', 1],
      ]),
    );
    const counts = [
      ...(fixture.nativeElement as HTMLElement).querySelectorAll(
        'app-cohort-groups-navigator .group-count [aria-hidden="true"]',
      ),
    ].map(count => count.textContent?.trim());
    expect(counts).toEqual(['0', '1']);
  });

  it('shows the students error with its retry instead of breaking on the member counts', () => {
    studentsError.set(new Error('GET /participants failed'));
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('app-cohort-groups-navigator')).not.toBeNull();
    expect(compiled.querySelector('app-error-state')?.textContent).toContain(
      'No se pudieron cargar los estudiantes',
    );
    expect(compiled.querySelector('app-cohort-group-members-manager')).toBeNull();
  });

  it('creates a group even when the groups list failed to load', () => {
    groupsError.set(new Error('GET /groups failed'));
    fixture.detectChanges();

    component.createGroup('Grupo Delta');

    expect(serviceMock.createGroup).toHaveBeenCalledWith('cohort-1', { name: 'Grupo Delta' });
  });

  it('keeps the workspace, its selection and search while the groups reload', () => {
    component.selectGroup('group-2');
    component.setSearch('ada');
    fixture.detectChanges();

    groupsLoading.set(true);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.groups-layout')?.getAttribute('aria-busy')).toBe('true');
    expect(compiled.querySelector('app-cohort-group-members-manager')).not.toBeNull();
    expect(component.selectedGroupId()).toBe('group-2');
    expect(component.search()).toBe('ada');
  });

  it('reports failed membership changes in one callout, with the requests quiet', () => {
    serviceMock.addStudentToGroup.mockReturnValue(throwError(() => new Error('PUT failed')));

    component.addParticipants(['enrollment-1', 'enrollment-2']);

    expect(serviceMock.addStudentToGroup).toHaveBeenCalledTimes(2);
    expect(serviceMock.addStudentToGroup.mock.calls[0][3]).toEqual({ quiet: true });
    expect(component.actionError()).not.toBe('');
  });

  it('opens the delete confirmation from the group actions menu', () => {
    const group = { id: 'group-1', courseCohortId: 'cohort-1', name: 'Grupo Alfa' };

    component.onGroupMenuSelect(group, { id: 'delete', label: 'Eliminar grupo' });

    expect(component.deletingGroup()).toEqual(group);
  });

  it('opens and closes create group modal', () => {
    expect(component.isCreateModalOpen()).toBe(false);
    component.openCreateModal();
    expect(component.isCreateModalOpen()).toBe(true);
    component.closeCreateModal();
    expect(component.isCreateModalOpen()).toBe(false);
  });

  it('creates group and reloads groups resource', () => {
    component.createGroup('Grupo Gamma');
    expect(serviceMock.createGroup).toHaveBeenCalledWith('cohort-1', { name: 'Grupo Gamma' });
    expect(component.isCreateModalOpen()).toBe(false);
  });

  it('opens roadmap assignment only after creating a later group when roadmaps exist', () => {
    component.createGroup('Grupo Gamma');
    expect(component.roadmapAssignmentGroup()?.id).toBe('group-3');
    expect(component.previousGroups().map(group => group.id)).toEqual(['group-1', 'group-2']);
  });

  it('does not open roadmap assignment for the first group or when no roadmap exists', () => {
    groupsValue.set([]);
    component.createGroup('Grupo Gamma');
    expect(component.roadmapAssignmentGroup()).toBeNull();
    groupsValue.set([alfa]);
    roadmapsResource.value.set([]);
    component.createGroup('Grupo Gamma');
    expect(component.roadmapAssignmentGroup()).toBeNull();
  });

  it('opens edit modal and updates group name', () => {
    const group = { id: 'group-1', courseCohortId: 'cohort-1', name: 'Grupo Alfa' };
    component.openEditModal(group);
    expect(component.editingGroup()).toEqual(group);

    component.updateGroup('Alfa Renombrado');
    expect(serviceMock.updateGroup).toHaveBeenCalledWith('cohort-1', 'group-1', {
      name: 'Alfa Renombrado',
    });
    expect(component.editingGroup()).toBeNull();
  });

  it('explains the groups next to the page title, not inside it', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const labels = [...compiled.querySelectorAll('.tab-header-title-row app-help-hint button')].map(
      button => button.getAttribute('aria-label'),
    );

    expect(labels).toEqual(['Ayuda: Grupos']);
    expect(compiled.querySelector('h2 app-help-hint')).toBeNull();
  });

  it('says why a group used by an access restriction cannot be deleted', () => {
    serviceMock.deleteGroup.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 409,
            error: { message: 'Cannot delete group because it is referenced by a restriction' },
          }),
      ),
    );
    component.openDeleteModal({ id: 'group-1', courseCohortId: 'cohort-1', name: 'Grupo Alfa' });

    component.confirmDeleteGroup();

    expect(component.deleteError()).toBe(
      'No se puede eliminar el grupo porque una restricción de acceso lo usa. Quitalo de esa restricción y volvé a intentar.',
    );
  });

  it('does not delete a group that still has students', () => {
    serviceMock.listStudents.mockReturnValue({
      value: () => ({
        content: [
          {
            id: 'enrollment-1',
            fullName: 'Ada Lovelace',
            status: 'VALIDATED',
            groups: [{ id: 'group-1', courseCohortId: 'cohort-1', name: 'Grupo Alfa' }],
          },
        ],
        totalElements: 1,
        totalPages: 1,
      }),
      hasValue: () => true,
      isLoading: () => false,
      error: () => null,
      reload: vi.fn(),
    });
    fixture = TestBed.createComponent(CohortGroupsPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();

    component.openDeleteModal(alfa);
    component.confirmDeleteGroup();

    expect(component.deleteError()).toBe(
      'Este grupo tiene 1 alumno(s) asignado(s). Antes de eliminarlo, movelos a otro grupo.',
    );
    expect(serviceMock.deleteGroup).not.toHaveBeenCalled();
  });

  it('opens delete modal and confirms deletion of group', () => {
    const group = { id: 'group-1', courseCohortId: 'cohort-1', name: 'Grupo Alfa' };
    component.openDeleteModal(group);
    expect(component.deletingGroup()).toEqual(group);

    component.confirmDeleteGroup();
    expect(serviceMock.deleteGroup).toHaveBeenCalledWith('cohort-1', 'group-1');
    expect(component.deletingGroup()).toBeNull();
  });
});
