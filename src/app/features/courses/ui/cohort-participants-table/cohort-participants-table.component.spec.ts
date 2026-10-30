import { beforeEach, describe, expect, it } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { GenericBadge, GenericEmptyState } from '@2026-p4-fe/ui';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { CohortGroup } from '../../data-access/cohort-groups.models';
import { CohortParticipant } from '../../data-access/cohort-participant.models';
import { ParticipantRowActionsComponent } from '../participant-row-actions/participant-row-actions.component';
import { CohortParticipantsTableComponent } from './cohort-participants-table.component';

describe('CohortParticipantsTableComponent', () => {
  let fixture: ComponentFixture<CohortParticipantsTableComponent>;
  let component: CohortParticipantsTableComponent;
  let element: HTMLElement;

  const mockGroups: CohortGroup[] = [
    { id: 'grp-1', name: 'Comisión 2K1', courseCohortId: 'cohort-100' },
    { id: 'grp-2', name: 'Comisión 2K2', courseCohortId: 'cohort-100' },
  ];

  const mockParticipants: CohortParticipant[] = [
    {
      id: 'p-1',
      userId: 'u-1',
      fullName: 'Martín Palermo',
      email: 'palermo@utn.edu.ar',
      role: 'PROFESSOR',
      status: 'ACTIVE',
      groupName: null,
      groups: [],
      lastConnectionDatetime: new Date(Date.now() - 1000 * 60 * 5).toISOString(), // 5 min ago
    },
    {
      id: 'p-2',
      userId: 'u-2',
      firstName: 'Juan',
      lastName: 'Riquelme',
      studentNumber: '89100',
      email: 'riquelme@utn.edu.ar',
      role: 'STUDENT',
      status: 'VALIDATED',
      groupName: 'Comisión 2K1',
      groups: [mockGroups[0]],
      lastConnectionDatetime: new Date(Date.now() - 1000 * 60 * 60 * 2).toISOString(), // 2 hours ago
    },
    {
      id: 'p-3',
      userId: 'u-3',
      fullName: 'Carlos Bianchi',
      email: 'bianchi@utn.edu.ar',
      role: 'GESTOR',
      status: 'PENDING',
      groupName: null,
      groups: [],
      lastConnectionDatetime: null,
    },
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [provideSpanishI18n()],
      imports: [CohortParticipantsTableComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(CohortParticipantsTableComponent);
    component = fixture.componentInstance;
    element = fixture.nativeElement as HTMLElement;
  });

  /** Row menus (⋮) of the table, one per rendered row with actions, in row order. */
  function rowActions(): ParticipantRowActionsComponent[] {
    return fixture.debugElement
      .queryAll(By.directive(ParticipantRowActionsComponent))
      .map(debug => debug.componentInstance as ParticipantRowActionsComponent);
  }

  /** Picks "Editar participante" in the row menu of the given row, as a user would. */
  function editRow(index: number): void {
    rowActions()[index].onSelect({ id: 'edit', label: '' });
    fixture.detectChanges();
  }

  it('renders generic-empty-state when participants array is empty', () => {
    fixture.componentRef.setInput('participants', []);
    fixture.detectChanges();

    const emptyState = fixture.debugElement.query(By.directive(GenericEmptyState));
    expect(emptyState).not.toBeNull();
    expect(element.querySelector('table')).toBeNull();
  });

  it('renders table rows for each participant', () => {
    fixture.componentRef.setInput('participants', mockParticipants);
    fixture.detectChanges();

    const emptyState = fixture.debugElement.query(By.directive(GenericEmptyState));
    expect(emptyState).toBeNull();

    const rows = element.querySelectorAll('.participant-row');
    expect(rows.length).toBe(3);
  });

  it('renders table columns in expected order without id, userId or legajo columns', () => {
    fixture.componentRef.setInput('participants', mockParticipants);
    fixture.componentRef.setInput('canEdit', true);
    fixture.detectChanges();

    const headers = Array.from(element.querySelectorAll('thead th')).map(
      th => th.textContent?.trim() ?? '',
    );
    // The first column is the bulk selection checkbox, without text.
    expect(headers).toEqual([
      '',
      'Participante',
      'Rol',
      'Grupo',
      'Estado',
      'Última actividad',
      'Acciones',
    ]);
    // The actions header is only for screen readers.
    expect(element.querySelector('thead th.actions-col .tpi-sr-only')?.textContent?.trim()).toBe(
      'Acciones',
    );

    const tableText = element.querySelector('table')?.textContent ?? '';
    expect(tableText).not.toContain('Legajo');
    expect(tableText).not.toContain('89100'); // studentNumber should not be displayed
    expect(tableText).not.toContain('u-1'); // userId should not be displayed
    expect(tableText).not.toContain('p-1'); // internal id should not be displayed
  });

  it('renders participant names, emails and connection times', () => {
    fixture.componentRef.setInput('participants', mockParticipants);
    fixture.detectChanges();

    // The email sits under the name, in the same column.
    const firstNameCell = element.querySelector('.participant-row .name-cell');
    expect(firstNameCell?.textContent).toContain('Martín Palermo');
    expect(firstNameCell?.querySelector('.email-text')?.textContent).toContain(
      'palermo@utn.edu.ar',
    );

    const text = element.textContent ?? '';
    expect(text).toContain('Martín Palermo');
    expect(text).toContain('palermo@utn.edu.ar');
    expect(text).toContain('Juan Riquelme');
    expect(text).toContain('riquelme@utn.edu.ar');
    expect(text).toContain('Comisión 2K1');
    expect(text).toContain('Hace 5 minutos');
    expect(text).toContain('Hace 2 horas');
  });

  it('renders appropriate badges for status and role', () => {
    fixture.componentRef.setInput('participants', mockParticipants);
    fixture.detectChanges();

    const badges = fixture.debugElement.queryAll(By.directive(GenericBadge));
    expect(badges.length).toBeGreaterThan(0);

    const text = element.textContent ?? '';
    expect(text).toContain('Profesor');
    expect(text).toContain('Estudiante');
    expect(text).toContain('Activo');
    expect(text).toContain('Pendiente');
  });

  it('renders a single row menu per row in the actions column when canEdit is true', () => {
    fixture.componentRef.setInput('participants', mockParticipants);
    fixture.componentRef.setInput('canEdit', true);
    fixture.detectChanges();

    const rowMenus = element.querySelectorAll('.actions-cell app-participant-row-actions');
    expect(rowMenus.length).toBe(3);
    expect(element.querySelectorAll('.actions-cell generic-dropdown').length).toBe(3);
    expect(
      rowActions()[0]
        .items()
        .map(item => item.id),
    ).toEqual(['edit', 'withdraw']);
    expect(rowActions()[0].items()[0].label).toBe('Editar participante');

    // Ensure no row menus exist in the role or group cells
    expect(element.querySelectorAll('.role-cell app-participant-row-actions').length).toBe(0);
    expect(element.querySelectorAll('.group-cell app-participant-row-actions').length).toBe(0);
  });

  it('picking "Editar participante" enters edit mode and enables role trigger for all, but group trigger ONLY for students', () => {
    fixture.componentRef.setInput('participants', mockParticipants);
    fixture.componentRef.setInput('availableGroups', mockGroups);
    fixture.componentRef.setInput('canEdit', true);
    fixture.detectChanges();

    // 1. Row 0: Martín Palermo (PROFESSOR)
    editRow(0);

    expect(component.activeEditId()).toBe(mockParticipants[0].id);
    const roleTriggerProf = element.querySelector<HTMLButtonElement>(
      '.role-cell .editable-trigger-btn',
    );
    const groupTriggerProf = element.querySelector<HTMLButtonElement>(
      '.group-cell .editable-trigger-btn',
    );
    expect(roleTriggerProf).not.toBeNull();
    // Professors must NOT be assigned to groups
    expect(groupTriggerProf).toBeNull();

    // The open row offers to close the edit
    expect(rowActions()[0].items()[0].label).toBe('Cerrar edición');

    // 2. Row 1: Juan Riquelme (STUDENT)
    editRow(1);

    expect(component.activeEditId()).toBe(mockParticipants[1].id);
    const roleTriggerStudent = element.querySelector<HTMLButtonElement>(
      '.role-cell .editable-trigger-btn',
    );
    const groupTriggerStudent = element.querySelector<HTMLButtonElement>(
      '.group-cell .editable-trigger-btn',
    );
    expect(roleTriggerStudent).not.toBeNull();
    // Students CAN be assigned to groups
    expect(groupTriggerStudent).not.toBeNull();
  });

  it('does not enable edit mode merely because a row is selected', () => {
    fixture.componentRef.setInput('participants', mockParticipants);
    fixture.componentRef.setInput('canEdit', true);
    fixture.componentRef.setInput('selectedIds', [mockParticipants[1].id]);
    fixture.detectChanges();

    expect(component.isRowEditing(mockParticipants[1])).toBe(false);
    expect(component.isRowEditing(mockParticipants[0])).toBe(false);

    const rows = element.querySelectorAll<HTMLTableRowElement>('.participant-row');
    expect(rows[1].classList.contains('editing-row')).toBe(false);
    expect(rows[0].classList.contains('editing-row')).toBe(false);
  });

  it('opens role dropdown upon clicking role and emits changeRole when selecting an option', () => {
    fixture.componentRef.setInput('participants', mockParticipants);
    fixture.componentRef.setInput('canEdit', true);
    fixture.detectChanges();

    let emittedRoleChange: { participant: CohortParticipant; newRole: string } | undefined;
    component.changeRole.subscribe(e => (emittedRoleChange = e));

    // 1. Edit row 0 from its menu
    editRow(0);

    // 2. Click role trigger
    const roleTrigger = element.querySelector<HTMLButtonElement>(
      '.role-cell .editable-trigger-btn',
    );
    roleTrigger?.click();
    fixture.detectChanges();

    // 3. Dropdown is displayed with roles
    const roleMenuItems = element.querySelectorAll<HTMLButtonElement>(
      '.role-cell .dropdown-menu-item',
    );
    expect(roleMenuItems.length).toBe(4);

    // 4. Select "Estudiante"
    roleMenuItems[0].click();
    fixture.detectChanges();

    expect(emittedRoleChange).toEqual({
      participant: mockParticipants[0],
      newRole: 'STUDENT',
    });
    expect(component.openDropdownType()).toBeNull();
  });

  it('opens multi-group dropdown and emits toggleGroup when selecting a group checkbox item', () => {
    fixture.componentRef.setInput('participants', mockParticipants);
    fixture.componentRef.setInput('availableGroups', mockGroups);
    fixture.componentRef.setInput('canEdit', true);
    fixture.detectChanges();

    let emittedToggle:
      { participant: CohortParticipant; group: CohortGroup; selected: boolean } | undefined;
    component.toggleGroup.subscribe(e => (emittedToggle = e));

    // 1. Edit row 1 (Student Riquelme, currently has Comisión 2K1) from its menu
    editRow(1);

    // 2. Click group trigger
    const groupTrigger = element.querySelector<HTMLButtonElement>(
      '.group-cell .editable-trigger-btn',
    );
    groupTrigger?.click();
    fixture.detectChanges();

    // 3. Multi-group dropdown has items for each group
    const groupCheckboxItems = element.querySelectorAll<HTMLButtonElement>(
      '.group-cell .checkbox-item',
    );
    expect(groupCheckboxItems.length).toBe(2);

    // First group is checked (Comisión 2K1)
    expect(groupCheckboxItems[0].getAttribute('aria-checked')).toBe('true');
    // Second group is not checked (Comisión 2K2)
    expect(groupCheckboxItems[1].getAttribute('aria-checked')).toBe('false');

    // 4. Click second group to add it
    groupCheckboxItems[1].click();
    fixture.detectChanges();

    expect(emittedToggle).toEqual({
      participant: mockParticipants[1],
      group: mockGroups[1],
      selected: true,
    });
  });

  it('hides row menus and actions column when canEdit is false', () => {
    fixture.componentRef.setInput('participants', mockParticipants);
    fixture.componentRef.setInput('canEdit', false);
    fixture.detectChanges();

    expect(rowActions().length).toBe(0);
    expect(element.querySelector('generic-dropdown')).toBeNull();
    expect(element.querySelector('.actions-col')).toBeNull();
  });

  it('renders generic-pagination and emits pageChange', () => {
    fixture.componentRef.setInput('participants', mockParticipants);
    fixture.componentRef.setInput('page', 0);
    fixture.componentRef.setInput('totalPages', 3);
    fixture.componentRef.setInput('total', 30);
    fixture.componentRef.setInput('pageSize', 10);
    fixture.detectChanges();

    let emittedPage = -1;
    component.pageChange.subscribe(p => (emittedPage = p));

    const paginationEl = element.querySelector('generic-pagination');
    expect(paginationEl).not.toBeNull();

    const nextBtn = element.querySelector<HTMLButtonElement>(
      'button[aria-label="Página siguiente"]',
    );
    expect(nextBtn).not.toBeNull();
    nextBtn?.click();

    expect(emittedPage).toBe(1);
  });

  it('offers "Dar de baja" in the row menu and emits deactivate output', () => {
    fixture.componentRef.setInput('participants', mockParticipants);
    fixture.componentRef.setInput('currentUserRole', 'PROFESSOR');
    fixture.componentRef.setInput('currentUserId', 'different-user');
    fixture.componentRef.setInput('canEdit', true);
    fixture.detectChanges();

    let emittedParticipant: CohortParticipant | undefined;
    component.deactivate.subscribe(p => (emittedParticipant = p));

    // Row 1 (Student Riquelme)
    const withdrawItem = rowActions()[1]
      .items()
      .find(item => item.id === 'withdraw');
    expect(withdrawItem).toBeDefined();
    expect(withdrawItem?.label).toBe('Dar de baja');
    expect(withdrawItem?.disabled).toBe(false);

    rowActions()[1].onSelect({ id: 'withdraw', label: 'Dar de baja' });
    fixture.detectChanges();

    expect(emittedParticipant).toEqual(mockParticipants[1]);
  });

  it('disables "Dar de baja" if current user does not outrank participant hierarchically', () => {
    fixture.componentRef.setInput('participants', mockParticipants);
    // Professor attempting to edit another Professor
    fixture.componentRef.setInput('currentUserRole', 'PROFESSOR');
    fixture.componentRef.setInput('currentUserId', 'different-user');
    fixture.componentRef.setInput('canEdit', true);
    fixture.detectChanges();

    // Martín Palermo (PROFESSOR)
    const withdrawItem = rowActions()[0]
      .items()
      .find(item => item.id === 'withdraw');
    expect(withdrawItem).toBeDefined();
    expect(withdrawItem?.disabled).toBe(true);
  });

  it('renders inactive-row class and disables modifications for inactive participant', () => {
    const inactiveParticipant: CohortParticipant = {
      id: 'p-inact',
      userId: 'u-inact',
      fullName: 'Lucas Viatri',
      email: 'viatri@utn.edu.ar',
      role: 'STUDENT',
      status: 'INACTIVE',
    };

    fixture.componentRef.setInput('participants', [inactiveParticipant]);
    fixture.componentRef.setInput('currentUserRole', 'PROFESSOR');
    fixture.componentRef.setInput('currentUserId', 'prof-user');
    fixture.componentRef.setInput('canEdit', true);
    fixture.detectChanges();

    const row = element.querySelector('.participant-row');
    expect(row?.classList.contains('inactive-row')).toBe(true);

    // The row menu offers no edit for an inactive participant, only reactivation when the
    // user can manage them
    expect(
      rowActions()[0]
        .items()
        .map(item => item.id),
    ).toEqual(['reactivate']);

    let reactivated: CohortParticipant | undefined;
    component.reactivate.subscribe(p => (reactivated = p));
    rowActions()[0].onSelect({ id: 'reactivate', label: '' });
    expect(reactivated).toEqual(inactiveParticipant);

    // Calling toggleEditRow directly is also prevented
    component.toggleEditRow(inactiveParticipant);
    expect(component.activeEditId()).toBeNull();
  });

  it('closes open dropdowns on Escape key press', () => {
    fixture.componentRef.setInput('participants', mockParticipants);
    fixture.componentRef.setInput('canEdit', true);
    fixture.detectChanges();

    editRow(0);

    const roleTrigger = element.querySelector<HTMLButtonElement>(
      '.role-cell .editable-trigger-btn',
    );
    roleTrigger?.click();
    fixture.detectChanges();

    expect(component.openDropdownType()).toBe('role');

    const container = element.querySelector<HTMLElement>('.role-cell .inline-dropdown-container');
    container?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();

    expect(component.openDropdownType()).toBeNull();
  });

  it('renders sortable header buttons with proper aria-sort attributes', () => {
    fixture.componentRef.setInput('participants', mockParticipants);
    fixture.componentRef.setInput('sortKey', 'name');
    fixture.componentRef.setInput('sortDir', 'asc');
    fixture.detectChanges();

    const nameTh = element.querySelector('th[aria-sort="ascending"]');
    expect(nameTh).not.toBeNull();
    expect(nameTh?.textContent).toContain('Participante');

    const roleTh = element.querySelector('thead th.role-col');
    expect(roleTh?.textContent).toContain('Rol');
    expect(roleTh?.getAttribute('aria-sort')).toBeNull();
  });

  it('emits sortChange when clicking on a sortable column header', () => {
    fixture.componentRef.setInput('participants', mockParticipants);
    fixture.componentRef.setInput('sortKey', 'name');
    fixture.componentRef.setInput('sortDir', 'asc');
    fixture.detectChanges();

    const sortEvents: { key: string; dir: string }[] = [];
    component.sortChange.subscribe(e => sortEvents.push(e));

    // Clicking name again should toggle to desc
    const nameBtn = element.querySelector<HTMLButtonElement>('th.name-col button.tpi-th-content');
    nameBtn?.click();
    expect(sortEvents).toEqual([{ key: 'name', dir: 'desc' }]);

    // Clicking role should switch to role asc
    const roleBtn = element.querySelector<HTMLButtonElement>('th.role-col button.tpi-th-content');
    roleBtn?.click();
    expect(sortEvents[1]).toEqual({ key: 'role', dir: 'asc' });
  });

  describe('progress of a student', () => {
    const offersProgress = (): boolean[] => rowActions().map(row => row.canViewProgress());

    it('offers nothing until the page enables it', () => {
      fixture.componentRef.setInput('participants', mockParticipants);
      fixture.componentRef.setInput('canEdit', true);
      fixture.detectChanges();

      expect(offersProgress()).toEqual([false, false, false]);
    });

    it('offers it on the student rows only, not on professors or managers', () => {
      fixture.componentRef.setInput('participants', mockParticipants);
      fixture.componentRef.setInput('canEdit', true);
      fixture.componentRef.setInput('showProgress', true);
      fixture.detectChanges();

      // mockParticipants: professor, student, manager.
      expect(offersProgress()).toEqual([false, true, false]);
    });

    it('does not offer it for a student without a user id', () => {
      fixture.componentRef.setInput('participants', [{ ...mockParticipants[1], userId: '' }]);
      fixture.componentRef.setInput('showProgress', true);
      fixture.detectChanges();

      expect(offersProgress()).toEqual([false]);
    });

    it('keeps the actions column for someone who may read but not edit', () => {
      fixture.componentRef.setInput('participants', mockParticipants);
      fixture.componentRef.setInput('canEdit', false);
      fixture.componentRef.setInput('showProgress', true);
      fixture.detectChanges();

      expect(element.querySelector('th.actions-col')).not.toBeNull();
      expect(
        rowActions()[1]
          .items()
          .map(item => item.id),
      ).toEqual(['progress']);
      expect(rowActions()[0].items()).toEqual([]);
    });

    it('still hides the actions column when there is nothing to edit or read', () => {
      fixture.componentRef.setInput('participants', mockParticipants);
      fixture.componentRef.setInput('canEdit', false);
      fixture.detectChanges();

      expect(element.querySelector('th.actions-col')).toBeNull();
      expect(rowActions().length).toBe(0);
    });

    it('tells the page which student was picked', () => {
      fixture.componentRef.setInput('participants', mockParticipants);
      fixture.componentRef.setInput('showProgress', true);
      fixture.detectChanges();
      const opened: CohortParticipant[] = [];
      component.viewProgress.subscribe(participant => opened.push(participant));

      rowActions()[1].onSelect({ id: 'progress', label: '' });

      expect(opened).toEqual([mockParticipants[1]]);
    });
  });
});
