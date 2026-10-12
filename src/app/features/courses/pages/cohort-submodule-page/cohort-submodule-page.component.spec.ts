import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';

import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CourseCohortDetail } from '../../data-access/cohort-detail.models';
import { CohortSubmodulePageComponent } from './cohort-submodule-page.component';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';

describe('CohortSubmodulePageComponent', () => {
  let fixture: ComponentFixture<CohortSubmodulePageComponent>;
  let component: CohortSubmodulePageComponent;
  let facade: CohortContextFacade;
  let router: Router;

  const mockCohort: CourseCohortDetail = {
    id: 'cohort-sub-1',
    courseBaseId: 'base-1',
    courseBaseName: 'Paradigmas de Programación',
    status: 'ACTIVE',
    startDate: '2026-03-01',
    endDate: '2026-07-15',
    invitationCode: 'PARAD-2026',
    professorRole: 'PROFESSOR',
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CohortSubmodulePageComponent],
      providers: [provideSpanishI18n(), CohortContextFacade, provideRouter([])],
    }).compileComponents();

    facade = TestBed.inject(CohortContextFacade);
    router = TestBed.inject(Router);
    facade.setCohort(mockCohort);

    fixture = TestBed.createComponent(CohortSubmodulePageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('renders default title and contextual description when no inputs provided', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Módulo de la Cohorte');
    expect(compiled.textContent).toContain('Paradigmas de Programación');
    expect(compiled.textContent).toContain('Volver a General');
  });

  it('renders custom title and description when provided via signal inputs', () => {
    fixture.componentRef.setInput('title', 'Padrón de Alumnos');
    fixture.componentRef.setInput('description', 'Listado oficial de alumnos matriculados.');
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Padrón de Alumnos');
    expect(compiled.textContent).toContain('Listado oficial de alumnos matriculados.');
  });

  it('navigates back to the general view when clicking return button', () => {
    let lastNavigated: unknown[] = [];
    router.navigate = (commands: readonly unknown[]): Promise<boolean> => {
      lastNavigated = [...commands];
      return Promise.resolve(true);
    };

    component.goBackToGeneral();

    expect(lastNavigated).toEqual(['/courses', 'cohort-sub-1', 'general']);
  });
});
