import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { GenericBadge, GenericEmptyState } from '@2026-p4-fe/ui';

import { CohortParticipant } from '../../data-access/cohort-participant.models';
import { CohortParticipantsTableComponent } from './cohort-participants-table.component';

describe('CohortParticipantsTableComponent', () => {
  let fixture: ComponentFixture<CohortParticipantsTableComponent>;
  let component: CohortParticipantsTableComponent;
  let element: HTMLElement;

  const mockParticipants: CohortParticipant[] = [
    {
      id: 'p-1',
      userId: 'u-1',
      fullName: 'Martín Palermo',
      email: 'palermo@utn.edu.ar',
      role: 'PROFESSOR',
      status: 'ACTIVE',
      groupName: null,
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
      lastConnectionDatetime: null,
    },
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CohortParticipantsTableComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(CohortParticipantsTableComponent);
    component = fixture.componentInstance;
    element = fixture.nativeElement as HTMLElement;
  });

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
    expect(headers).toEqual([
      'Nombre Completo',
      'Email',
      'Rol',
      'Grupo',
      'Estado',
      'Última Conexión',
      'Acciones',
    ]);

    const tableText = element.querySelector('table')?.textContent ?? '';
    expect(tableText).not.toContain('Legajo');
    expect(tableText).not.toContain('89100'); // studentNumber should not be displayed
    expect(tableText).not.toContain('u-1'); // userId should not be displayed
    expect(tableText).not.toContain('p-1'); // internal id should not be displayed
  });

  it('renders participant names, emails and connection times', () => {
    fixture.componentRef.setInput('participants', mockParticipants);
    fixture.detectChanges();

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

  it('renders a single edit pencil button per row in the actions column when canEdit is true', () => {
    fixture.componentRef.setInput('participants', mockParticipants);
    fixture.componentRef.setInput('canEdit', true);
    fixture.detectChanges();

    const editRowButtons = element.querySelectorAll<HTMLButtonElement>(
      '.actions-cell .edit-action-btn',
    );
    expect(editRowButtons.length).toBe(3);

    // Ensure no pencil buttons exist in the role or group cells
    const rolePencils = element.querySelectorAll('.role-cell .edit-action-btn');
    const groupPencils = element.querySelectorAll('.group-cell .edit-action-btn');
    expect(rolePencils.length).toBe(0);
    expect(groupPencils.length).toBe(0);
  });

  it('clicking the row pencil enters edit mode and enables role and group dropdown triggers', () => {
    fixture.componentRef.setInput('participants', mockParticipants);
    fixture.componentRef.setInput('availableGroups', ['Comisión 2K1', 'Comisión 2K2']);
    fixture.componentRef.setInput('canEdit', true);
    fixture.detectChanges();

    const editRowButtons = element.querySelectorAll<HTMLButtonElement>(
      '.actions-cell .edit-action-btn',
    );
    editRowButtons[0].click();
    fixture.detectChanges();

    expect(component.activeEditId()).toBe(mockParticipants[0].id);

    const roleTrigger = element.querySelector<HTMLButtonElement>(
      '.role-cell .editable-trigger-btn',
    );
    const groupTrigger = element.querySelector<HTMLButtonElement>(
      '.group-cell .editable-trigger-btn',
    );
    expect(roleTrigger).not.toBeNull();
    expect(groupTrigger).not.toBeNull();
  });

  it('opens role dropdown upon clicking role and emits changeRole when selecting an option', () => {
    fixture.componentRef.setInput('participants', mockParticipants);
    fixture.componentRef.setInput('canEdit', true);
    fixture.detectChanges();

    let emittedRoleChange: { participant: CohortParticipant; newRole: string } | undefined;
    component.changeRole.subscribe(e => (emittedRoleChange = e));

    // 1. Click pencil on row 0
    const editRowButtons = element.querySelectorAll<HTMLButtonElement>(
      '.actions-cell .edit-action-btn',
    );
    editRowButtons[0].click();
    fixture.detectChanges();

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

  it('opens group dropdown upon clicking group and emits changeGroup when selecting an option', () => {
    fixture.componentRef.setInput('participants', mockParticipants);
    fixture.componentRef.setInput('availableGroups', ['Comisión 2K1', 'Comisión 2K2']);
    fixture.componentRef.setInput('canEdit', true);
    fixture.detectChanges();

    let emittedGroupChange:
      { participant: CohortParticipant; newGroupId: string | null } | undefined;
    component.changeGroup.subscribe(e => (emittedGroupChange = e));

    // 1. Click pencil on row 1
    const editRowButtons = element.querySelectorAll<HTMLButtonElement>(
      '.actions-cell .edit-action-btn',
    );
    editRowButtons[1].click();
    fixture.detectChanges();

    // 2. Click group trigger
    const groupTrigger = element.querySelector<HTMLButtonElement>(
      '.group-cell .editable-trigger-btn',
    );
    groupTrigger?.click();
    fixture.detectChanges();

    // 3. Dropdown has "Sin grupo asignado" + 2 available groups
    const groupMenuItems = element.querySelectorAll<HTMLButtonElement>(
      '.group-cell .dropdown-menu-item',
    );
    expect(groupMenuItems.length).toBe(3);

    // 4. Select "Sin grupo asignado"
    groupMenuItems[0].click();
    fixture.detectChanges();

    expect(emittedGroupChange).toEqual({
      participant: mockParticipants[1],
      newGroupId: null,
    });
  });

  it('hides edit buttons and actions column when canEdit is false', () => {
    fixture.componentRef.setInput('participants', mockParticipants);
    fixture.componentRef.setInput('canEdit', false);
    fixture.detectChanges();

    const editButtons = element.querySelectorAll('.edit-action-btn');
    expect(editButtons.length).toBe(0);
    expect(element.querySelector('.actions-col')).toBeNull();
  });

  it('renders pagination and emits pageChange', () => {
    fixture.componentRef.setInput('participants', mockParticipants);
    fixture.componentRef.setInput('page', 0);
    fixture.componentRef.setInput('totalPages', 3);
    fixture.detectChanges();

    let emittedPage = -1;
    component.pageChange.subscribe(p => (emittedPage = p));

    const nextBtn = element.querySelector<HTMLButtonElement>(
      '.page-nav-btn[aria-label="Página siguiente"]',
    );
    expect(nextBtn).not.toBeNull();
    nextBtn?.click();

    expect(emittedPage).toBe(1);
  });
});
