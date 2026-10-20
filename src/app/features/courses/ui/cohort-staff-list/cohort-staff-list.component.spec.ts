import { ComponentFixture, TestBed } from '@angular/core/testing';

import {
  CourseCohortProfessorItem,
  ProfessorCandidate,
} from '../../data-access/professor-assignment.models';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { CohortStaffListComponent } from './cohort-staff-list.component';

describe('CohortStaffListComponent', () => {
  let fixture: ComponentFixture<CohortStaffListComponent>;
  let component: CohortStaffListComponent;
  let compiled: HTMLElement;

  const candidates: ProfessorCandidate[] = [
    { id: 'user-1', fullName: 'María González', role: 'teacher' },
    { id: 'user-2', fullName: 'Sofía López', role: 'student' },
  ];

  function member(
    professorId: string,
    rol: CourseCohortProfessorItem['rol'],
    createdAt = '2026-03-10T12:00:00Z',
  ): CourseCohortProfessorItem {
    return {
      id: `assignment-${professorId}`,
      courseCohortId: 'cohort-1',
      professorId,
      rol,
      activo: true,
      createdAt,
    };
  }

  function render(inputs: {
    members?: CourseCohortProfessorItem[];
    loading?: boolean;
    error?: string;
  }): void {
    fixture.componentRef.setInput('members', inputs.members ?? []);
    fixture.componentRef.setInput('candidates', candidates);
    fixture.componentRef.setInput('loading', inputs.loading ?? false);
    fixture.componentRef.setInput('error', inputs.error ?? '');
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [provideSpanishI18n()],
      imports: [CohortStaffListComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(CohortStaffListComponent);
    component = fixture.componentInstance;
    compiled = fixture.nativeElement as HTMLElement;
  });

  it('lists each member with the permission granted by the gestor', () => {
    render({ members: [member('user-1', 'PROFESSOR'), member('user-2', 'PROFESSOR_READ_ONLY')] });

    const [first, second] = component.rows();
    expect(first['nombre']).toBe('María González');
    expect(first['permiso']).toBe('Profesor con escritura');
    expect(second['nombre']).toBe('Sofía López');
    expect(second['permiso']).toBe('Profesor de solo lectura');
    expect(compiled.textContent).toContain('Equipo docente');
    expect(compiled.textContent).toContain('(2)');
    expect(compiled.querySelector('generic-table')).toBeTruthy();
  });

  it('labels the cohort owner as Gestor', () => {
    render({ members: [member('user-1', 'GESTOR')] });

    expect(component.rows()[0]['permiso']).toBe('Gestor');
  });

  it('falls back to a short user reference when the user name is unknown', () => {
    render({ members: [member('9f8e7d6c-1111-2222-3333-444455556666', 'PROFESSOR')] });

    expect(component.rows()[0]['nombre']).toBe('Usuario …55556666');
  });

  it('formats the incorporation date and tolerates an invalid one', () => {
    render({
      members: [
        member('user-1', 'PROFESSOR', '2026-03-10T12:00:00Z'),
        member('user-2', 'PROFESSOR', 'fecha-invalida'),
      ],
    });

    expect(component.rows()[0]['incorporado']).toBe('10/03/2026');
    expect(component.rows()[1]['incorporado']).toBe('—');
  });

  it('shows a spinner while the staff is loading', () => {
    render({ loading: true });

    expect(compiled.querySelector('generic-spinner')).toBeTruthy();
    expect(compiled.querySelector('generic-table')).toBeNull();
  });

  it('shows an error message when the staff cannot be loaded', () => {
    render({ error: 'Revisá que el backend esté activo.' });

    expect(compiled.querySelector('generic-callout')).toBeTruthy();
    expect(compiled.textContent).toContain('No se pudo cargar el equipo docente');
    expect(compiled.querySelector('generic-table')).toBeNull();
  });

  it('marks current user with (tú) when currentUserId matches', () => {
    fixture.componentRef.setInput('currentUserId', 'user-1');
    render({ members: [member('user-1', 'PROFESSOR')] });

    expect(component.rows()[0]['nombre']).toBe('María González (tú)');
  });
});
