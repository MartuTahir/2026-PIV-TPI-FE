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

  it('renders participant names, emails, student numbers and connection times', () => {
    fixture.componentRef.setInput('participants', mockParticipants);
    fixture.detectChanges();

    const text = element.textContent ?? '';
    expect(text).toContain('Martín Palermo');
    expect(text).toContain('palermo@utn.edu.ar');
    expect(text).toContain('Juan Riquelme');
    expect(text).toContain('89100');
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

  it('emits editRole when clicking edit role button', () => {
    fixture.componentRef.setInput('participants', mockParticipants);
    fixture.componentRef.setInput('canEdit', true);
    fixture.detectChanges();

    let emitted: CohortParticipant | undefined;
    component.editRole.subscribe(p => (emitted = p));

    const editRoleButtons = element.querySelectorAll<HTMLButtonElement>(
      '.role-cell .edit-action-btn',
    );
    expect(editRoleButtons.length).toBe(3);

    editRoleButtons[0].click();
    expect(emitted).toEqual(mockParticipants[0]);
  });

  it('emits editGroup when clicking edit group button', () => {
    fixture.componentRef.setInput('participants', mockParticipants);
    fixture.componentRef.setInput('canEdit', true);
    fixture.detectChanges();

    let emitted: CohortParticipant | undefined;
    component.editGroup.subscribe(p => (emitted = p));

    const editGroupButtons = element.querySelectorAll<HTMLButtonElement>(
      '.group-cell .edit-action-btn',
    );
    expect(editGroupButtons.length).toBe(3);

    editGroupButtons[1].click();
    expect(emitted).toEqual(mockParticipants[1]);
  });

  it('hides edit buttons when canEdit is false', () => {
    fixture.componentRef.setInput('participants', mockParticipants);
    fixture.componentRef.setInput('canEdit', false);
    fixture.detectChanges();

    const editButtons = element.querySelectorAll('.edit-action-btn');
    expect(editButtons.length).toBe(0);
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
