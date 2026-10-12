import { ComponentFixture, TestBed } from '@angular/core/testing';

import { CourseCohortDetail } from '../../data-access/cohort-detail.models';
import { CohortProfessorHeaderComponent } from './cohort-professor-header.component';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';

describe('CohortProfessorHeaderComponent', () => {
  let component: CohortProfessorHeaderComponent;
  let fixture: ComponentFixture<CohortProfessorHeaderComponent>;

  const mockCohort: CourseCohortDetail = {
    id: 'cohort-1',
    courseBaseId: 'base-1',
    courseBaseName: 'Algoritmos y Estructuras de Datos',
    status: 'ACTIVE',
    startDate: '2026-03-15',
    endDate: '2026-07-20',
    invitationCode: 'ALGO-2026',
    professorRole: 'PROFESSOR',
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [provideSpanishI18n()],
      imports: [CohortProfessorHeaderComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(CohortProfessorHeaderComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('cohort', mockCohort);
    fixture.componentRef.setInput('canWrite', true);
    fixture.componentRef.setInput('roleLabel', 'Profesor');
    fixture.detectChanges();
  });

  it('renders the course title', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const title = compiled.querySelector('.course-title');
    expect(title?.textContent).toContain('Algoritmos y Estructuras de Datos');
  });

  it('renders status badge and role badge', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Activa');
    expect(compiled.textContent).toContain('Profesor');
  });

  it('renders formatted period dates', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('15/03/2026 — 20/07/2026');
  });

  it('renders the invitation code and copy button', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const codeEl = compiled.querySelector('.invitation-code');
    expect(codeEl?.textContent).toContain('ALGO-2026');
  });

  it('emits back event when clicking return button', () => {
    let backEmitted = false;
    component.back.subscribe(() => {
      backEmitted = true;
    });

    const compiled = fixture.nativeElement as HTMLElement;
    const backBtn = compiled.querySelector<HTMLElement>('generic-button')!;
    backBtn.click();

    expect(backEmitted).toBe(true);
  });

  it('shows the configured display name, the course base name and the color mark', () => {
    fixture.componentRef.setInput('cohort', {
      ...mockCohort,
      settings: { displayName: 'Comisión 1 - Mañana', color: '#3A86FF' },
    });
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.course-title')?.textContent).toContain('Comisión 1 - Mañana');
    expect(compiled.querySelector('.course-base-name')?.textContent).toContain(
      mockCohort.courseBaseName,
    );
    expect(compiled.querySelector<HTMLElement>('.color-mark')?.style.background).toBeTruthy();
  });

  it('keeps the course base name as title when no display name is configured', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.course-title')?.textContent).toContain(
      mockCohort.courseBaseName,
    );
    expect(compiled.querySelector('.course-base-name')).toBeNull();
    expect(compiled.querySelector('.color-mark')).toBeNull();
  });
});
