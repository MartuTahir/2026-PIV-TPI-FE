import { ComponentFixture, TestBed } from '@angular/core/testing';

import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CourseCohortDetail } from '../../data-access/cohort-detail.models';
import { CohortGeneralPageComponent } from './cohort-general-page.component';

describe('CohortGeneralPageComponent', () => {
  let fixture: ComponentFixture<CohortGeneralPageComponent>;
  let facade: CohortContextFacade;

  const mockCohort: CourseCohortDetail = {
    id: 'cohort-200',
    courseBaseId: 'base-1',
    courseBaseName: 'Programación IV',
    status: 'ACTIVE',
    startDate: '2026-03-01',
    endDate: '2026-07-15',
    invitationCode: 'PROG4-2026',
    professorRole: 'PROFESSOR',
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CohortGeneralPageComponent],
      providers: [CohortContextFacade],
    }).compileComponents();

    facade = TestBed.inject(CohortContextFacade);
    facade.setCohort(mockCohort);

    fixture = TestBed.createComponent(CohortGeneralPageComponent);
    fixture.detectChanges();
  });

  it('renders course name and general header', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Programación IV');
    expect(compiled.textContent).toContain('Contenidos y Actividades');
  });

  it('renders Moodle-style sections host container and empty state slot', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const hostEl = compiled.querySelector('.moodle-sections-host');
    expect(hostEl).toBeTruthy();
    expect(compiled.querySelector('generic-empty-state')).toBeTruthy();
    expect(compiled.textContent).toContain('Estructura del Curso (Secciones y Actividades)');
  });
});
