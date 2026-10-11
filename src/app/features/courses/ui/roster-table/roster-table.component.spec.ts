import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { RosterStudent } from '../../data-access/roster.models';
import { RosterTableComponent } from './roster-table.component';

describe('RosterTableComponent', () => {
  let fixture: ComponentFixture<RosterTableComponent>;
  let compiled: HTMLElement;

  const students: RosterStudent[] = [
    {
      studentNumber: '11999',
      firstName: 'Patricia',
      lastName: 'Gonzalez',
      institutionalEmail: 'pgonzalez@academia.utn.edu.ar',
    },
    {
      studentNumber: '11998',
      firstName: 'Mariana',
      lastName: 'Rodriguez',
      institutionalEmail: 'mrodriguez@academia.utn.edu.ar',
    },
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RosterTableComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(RosterTableComponent);
    fixture.componentRef.setInput('students', students);
    fixture.detectChanges();
    compiled = fixture.nativeElement as HTMLElement;
  });

  it('renders the institutional generic-table component', () => {
    expect(fixture.debugElement.query(By.css('generic-table'))).not.toBeNull();
  });

  it('exposes an accessible region labeling the official roster', () => {
    const region = compiled.querySelector('[role="region"]');
    expect(region?.getAttribute('aria-label')).toContain('Padrón oficial de la cohorte');
  });

  it('maps students to the GenericTable row contract', () => {
    expect(fixture.componentInstance.rows()).toEqual([
      {
        studentNumber: '11999',
        fullName: 'Patricia Gonzalez',
        institutionalEmail: 'pgonzalez@academia.utn.edu.ar',
      },
      {
        studentNumber: '11998',
        fullName: 'Mariana Rodriguez',
        institutionalEmail: 'mrodriguez@academia.utn.edu.ar',
      },
    ]);
  });

  it('renders every student legajo, name and email from the input', () => {
    const table = compiled.querySelector('generic-table');
    expect(table?.textContent).toContain('11999');
    expect(table?.textContent).toContain('Patricia Gonzalez');
    expect(table?.textContent).toContain('pgonzalez@academia.utn.edu.ar');
    expect(table?.textContent).toContain('11998');
    expect(table?.textContent).toContain('Mariana Rodriguez');
    expect(table?.textContent).toContain('mrodriguez@academia.utn.edu.ar');
  });

  it('recomputes rows when the students input changes', () => {
    fixture.componentRef.setInput('students', [
      {
        studentNumber: '11977',
        firstName: 'Nuevo',
        lastName: 'Estudiante',
        institutionalEmail: 'nuevo@academia.utn.edu.ar',
      },
    ]);
    fixture.detectChanges();

    const table = compiled.querySelector('generic-table');
    expect(table?.textContent).toContain('11977');
    expect(table?.textContent).toContain('Nuevo Estudiante');
    expect(table?.textContent).toContain('nuevo@academia.utn.edu.ar');
  });

  it('falls back to institutional email for fullName when name is empty', () => {
    fixture.componentRef.setInput('students', [
      {
        studentNumber: '11955',
        firstName: '',
        lastName: '',
        institutionalEmail: 'sin.nombre@academia.utn.edu.ar',
      },
    ]);
    fixture.detectChanges();

    expect(fixture.componentInstance.rows()[0]['fullName']).toBe('sin.nombre@academia.utn.edu.ar');
  });
});
