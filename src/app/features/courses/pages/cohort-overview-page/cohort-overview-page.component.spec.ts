import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';

import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CourseCohortDetail } from '../../data-access/cohort-detail.models';
import { CohortOverviewPageComponent } from './cohort-overview-page.component';

class RouterStub {
  lastNavigatedCommands: unknown[] = [];

  navigate(commands: readonly unknown[]): Promise<boolean> {
    this.lastNavigatedCommands = [...commands];
    return Promise.resolve(true);
  }
}

describe('CohortOverviewPageComponent', () => {
  let fixture: ComponentFixture<CohortOverviewPageComponent>;
  let facade: CohortContextFacade;
  let router: RouterStub;

  const mockCohort: CourseCohortDetail = {
    id: 'cohort-200',
    courseBaseId: 'base-1',
    courseBaseName: 'Sistemas Operativos',
    status: 'ACTIVE',
    startDate: '2026-03-01',
    endDate: '2026-07-15',
    invitationCode: 'SO-2026',
    professorRole: 'WRITE',
  };

  beforeEach(async () => {
    router = new RouterStub();

    await TestBed.configureTestingModule({
      imports: [CohortOverviewPageComponent],
      providers: [CohortContextFacade, { provide: Router, useValue: router }],
    }).compileComponents();

    facade = TestBed.inject(CohortContextFacade);
    facade.setCohort(mockCohort);

    fixture = TestBed.createComponent(CohortOverviewPageComponent);
    fixture.detectChanges();
  });

  it('renders overview header and course name', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Sistemas Operativos');
    expect(compiled.textContent).toContain('Panel de Gestión de Cohorte');
  });

  it('displays formatted period dates and role badge', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('01/03/2026 — 15/07/2026');
  });

  it('navigates to submodules when clicking shortcut buttons', () => {
    const component = fixture.componentInstance;
    component.navigateTo('roster');

    expect(router.lastNavigatedCommands).toEqual(['/courses', 'cohort-200', 'roster']);
  });
});
