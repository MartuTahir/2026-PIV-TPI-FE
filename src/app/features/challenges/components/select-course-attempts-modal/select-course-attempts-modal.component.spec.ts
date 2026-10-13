import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, of } from 'rxjs';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { CoursesService } from '../../../courses/data-access/courses.service';
import { MyCohortSummary } from '../../../courses/data-access/course-cohort.models';
import { Challenge } from '../../types/challenge-response';
import { SelectCourseAttemptsModalComponent } from './select-course-attempts-modal.component';

describe('SelectCourseAttemptsModalComponent', () => {
  let fixture: ComponentFixture<SelectCourseAttemptsModalComponent>;
  let component: SelectCourseAttemptsModalComponent;

  const mockCoursesService = {
    getMyCohorts: (): Observable<MyCohortSummary[]> =>
      of([
        {
          id: 'course-1',
          courseBaseName: 'Algoritmos y Estructuras',
          status: 'ACTIVE',
        },
        {
          id: 'course-2',
          courseBaseName: 'Programación Avanzada',
          status: 'ACTIVE',
        },
      ] as MyCohortSummary[]),
  };

  const sampleChallenge: Challenge = {
    id: 'ch-1',
    authorId: 'auth-1',
    type: 'PRACTICAL',
    status: 'PUBLISHED',
    incomplete: false,
    currentVersion: 1,
    title: 'Desafío de prueba',
    description: null,
    difficulty: 'BASIC',
    mandatory: true,
    retries: 3,
    approvalThreshold: 60,
    createdAt: '2026-01-01',
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SelectCourseAttemptsModalComponent],
      providers: [provideSpanishI18n(), { provide: CoursesService, useValue: mockCoursesService }],
    }).compileComponents();

    fixture = TestBed.createComponent(SelectCourseAttemptsModalComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('challenge', sampleChallenge);
    fixture.detectChanges();
  });

  it('loads cohorts and populates course options', () => {
    component.loadCohorts();
    expect(component.cohorts().length).toBe(2);
    expect(component.courseOptions.length).toBe(2);
    expect(component.selectedCourseId()).toBe('course-1');
  });

  it('emits courseSelected on confirm', () => {
    let emitted: { challenge: Challenge; courseId: string } | undefined;
    component.courseSelected.subscribe(event => {
      emitted = event;
    });

    component.loadCohorts();
    component.onConfirm();

    expect(emitted).toBeDefined();
    expect(emitted?.challenge.id).toBe('ch-1');
    expect(emitted?.courseId).toBe('course-1');
    expect(component.open()).toBe(false);
  });

  it('emits courseSelected with manual course ID when in manual mode', () => {
    let emitted: { challenge: Challenge; courseId: string } | undefined;
    component.courseSelected.subscribe(event => {
      emitted = event;
    });

    component.isManualMode.set(true);
    component.manualCourseId.set('dafa123c-89f5-4721-922b-ac286923a11c');
    component.onConfirm();

    expect(emitted).toBeDefined();
    expect(emitted?.challenge.id).toBe('ch-1');
    expect(emitted?.courseId).toBe('dafa123c-89f5-4721-922b-ac286923a11c');
    expect(component.open()).toBe(false);
  });

  it('emits cancelled on cancel', () => {
    let cancelled = false;
    component.cancelled.subscribe(() => {
      cancelled = true;
    });

    component.onCancel();
    expect(cancelled).toBe(true);
    expect(component.open()).toBe(false);
  });
});
