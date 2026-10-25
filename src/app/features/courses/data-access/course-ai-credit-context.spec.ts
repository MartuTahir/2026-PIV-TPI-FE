import { beforeEach, describe, expect, it } from 'vitest';
import { HttpErrorResponse } from '@angular/common/http';
import { ApplicationRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';

import { of } from 'rxjs';

import { provideSpanishI18n } from '../../../core/i18n/i18n-testing';
import { I18nPort } from '../../../core/i18n';
import { TokenStoreService } from '../../../core/services/token-store.service';
import { CohortContextFacade } from './cohort-context.facade';
import {
  canRetryCourseCredits,
  courseCreditDomain,
  courseCreditUsd,
  createCourseCreditContext,
} from './course-ai-credit-context';

describe('professor credit query context', () => {
  beforeEach(() => TestBed.resetTestingModule());
  it('reads ancestor cohort params and pauses queries for a different cohort, student role or logout', () => {
    const cohort = signal({ id: 'c1', aiEnabled: true });
    const subject = signal<string | null>('teacher');
    const isStudent = signal(false);
    const parent = {
      paramMap: of(convertToParamMap({ cohortId: 'c1' })),
      snapshot: { paramMap: convertToParamMap({ cohortId: 'c1' }) },
    };
    const child = {
      paramMap: of(convertToParamMap({ studentId: 's1' })),
      snapshot: { paramMap: convertToParamMap({ studentId: 's1' }) },
    };
    TestBed.configureTestingModule({
      providers: [
        provideSpanishI18n(),
        { provide: ActivatedRoute, useValue: { ...child, pathFromRoot: [parent, child] } },
        { provide: CohortContextFacade, useValue: { cohort, isStudent, canWrite: signal(false) } },
        { provide: TokenStoreService, useValue: { userId: subject } },
      ],
    });
    const context = TestBed.runInInjectionContext(createCourseCreditContext);
    TestBed.inject(ApplicationRef).tick();
    expect(context.query()?.cohortId).toBe('c1');
    expect(context.studentId()).toBe('s1');
    expect(context.canWrite()).toBe(false);
    context.from.set('2026-02-29');
    context.to.set('2026-03-01');
    expect(context.applyRange()).toBe(false);
    expect(context.query()?.from).toBeUndefined();
    context.from.set('2026-10-01');
    context.to.set('2026-10-23');
    expect(context.applyRange()).toBe(true);
    context.setGranularity('week');
    expect(context.query()?.granularity).toBe('week');
    context.setGranularity('invalid');
    expect(context.query()?.granularity).toBe('week');
    context.clearRange();
    expect(context.query()?.from).toBeUndefined();
    cohort.set({ id: 'other', aiEnabled: true });
    expect(context.query()).toBeUndefined();
    cohort.set({ id: 'c1', aiEnabled: true });
    isStudent.set(true);
    expect(context.query()).toBeUndefined();
    isStudent.set(false);
    subject.set(null);
    expect(context.query()).toBeUndefined();
  });
  it('formats exact USD without rounding and handles unknown domains and denied access safely', () => {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
    const i18n = TestBed.inject(I18nPort);
    expect(courseCreditUsd('900719925474099312345.00000001', i18n)).toBe(
      '900.719.925.474.099.312.345,00000001 USD',
    );
    expect(courseCreditUsd(null, i18n)).toBe('Sin datos');
    expect(courseCreditDomain('authoring', i18n)).toBe('Autoría');
    expect(courseCreditDomain('practical_grader', i18n)).toBe('Corrección práctica');
    expect(courseCreditDomain(null, i18n)).toBe(courseCreditDomain('future', i18n));
    expect(canRetryCourseCredits(new HttpErrorResponse({ status: 403 }))).toBe(false);
    expect(canRetryCourseCredits(new HttpErrorResponse({ status: 503 }))).toBe(true);
  });
});
