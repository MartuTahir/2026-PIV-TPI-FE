import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CohortGroupsService } from '../../data-access/cohort-groups.service';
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

  beforeEach(async () => {
    serviceMock = {
      listGroups: vi.fn().mockReturnValue({
        value: () => [
          { id: 'group-1', courseCohortId: 'cohort-1', name: 'Grupo Alfa' },
          { id: 'group-2', courseCohortId: 'cohort-1', name: 'Grupo Beta' },
        ],
        isLoading: () => false,
        error: () => null,
        reload: vi.fn(),
      }),
      listStudents: vi.fn().mockReturnValue({
        value: () => ({ content: [], totalElements: 0, totalPages: 0 }),
        isLoading: () => false,
        error: () => null,
        reload: vi.fn(),
      }),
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

    await TestBed.configureTestingModule({
      imports: [CohortGroupsPageComponent],
      providers: [
        provideSpanishI18n(),
        { provide: CohortGroupsService, useValue: serviceMock },
        { provide: CohortContextFacade, useValue: facadeMock },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CohortGroupsPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('renders groups and selects first group by default', () => {
    expect(component.groups().length).toBe(2);
    expect(component.selectedGroupId()).toBe('group-1');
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

  it('opens delete modal and confirms deletion of group', () => {
    const group = { id: 'group-1', courseCohortId: 'cohort-1', name: 'Grupo Alfa' };
    component.openDeleteModal(group);
    expect(component.deletingGroup()).toEqual(group);

    component.confirmDeleteGroup();
    expect(serviceMock.deleteGroup).toHaveBeenCalledWith('cohort-1', 'group-1');
    expect(component.deletingGroup()).toBeNull();
  });
});
