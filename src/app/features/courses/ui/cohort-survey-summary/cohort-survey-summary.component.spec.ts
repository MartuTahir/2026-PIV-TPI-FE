// @vitest-environment jsdom
import '@angular/compiler';
import { ɵresolveComponentResources as resolveComponentResources } from '@angular/core';
import { SIGNAL } from '@angular/core/primitives/signals';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';

try {
  TestBed.initTestEnvironment(BrowserTestingModule, platformBrowserTesting());
} catch {
  // Already initialized
}

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import type { CohortSurveyKpi } from '../../data-access/cohort-dashboard.models';
import { CohortSurveySummaryComponent } from './cohort-survey-summary.component';

function setSignalInput<T>(inputSignal: unknown, value: T): void {
  const node = (
    inputSignal as Record<symbol, { applyValueToInputSignal: (n: unknown, v: T) => void }>
  )[SIGNAL];
  if (node && typeof node.applyValueToInputSignal === 'function') {
    node.applyValueToInputSignal(node, value);
  }
}

describe('CohortSurveySummaryComponent', () => {
  let fixture: ComponentFixture<CohortSurveySummaryComponent>;
  let component: CohortSurveySummaryComponent;

  const mockSurvey: CohortSurveyKpi = {
    courseId: 'cohort-100',
    responses: 35,
    abstentions: 5,
    satisfiedPct: 88.5,
    detractorPct: 4.2,
    insufficientSample: false,
    availableAfterCourseClose: false,
    distribution: {
      1: 1,
      2: 2,
      3: 3,
      4: 12,
      5: 17,
    },
  };

  beforeAll(async () => {
    await resolveComponentResources(() => Promise.resolve(''));
  });

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CohortSurveySummaryComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();

    fixture = TestBed.createComponent(CohortSurveySummaryComponent);
    component = fixture.componentInstance;
  });

  function setInputs(inputs: {
    state: 'loading' | 'error' | 'ready';
    survey?: CohortSurveyKpi;
    cohortId?: string;
    forbidden?: boolean;
  }): void {
    setSignalInput(component.state, inputs.state);
    setSignalInput(component.survey, inputs.survey);
    setSignalInput(component.cohortId, inputs.cohortId);
    setSignalInput(component.forbidden, inputs.forbidden ?? false);
    fixture.detectChanges();
  }

  it('computes response counters, satisfied and detractor percentages correctly', () => {
    setInputs({ state: 'ready', survey: mockSurvey, cohortId: 'cohort-100' });
    const instance = component as unknown as {
      responses: () => number;
      abstentionsText: () => string;
      satisfiedText: () => string;
      detractorText: () => string;
      canShowDistribution: () => boolean;
      exportUrl: () => string | null;
    };

    expect(instance.responses()).toBe(35);
    expect(instance.abstentionsText()).toBe('5');
    expect(instance.satisfiedText()).toBe('88,5%');
    expect(instance.detractorText()).toBe('4,2%');
    expect(instance.canShowDistribution()).toBe(true);
    expect(instance.exportUrl()).toBe(
      '/api/backoffice/reports/courses/cohort-100/kpis/export?format=CSV',
    );
  });

  it('prevents distribution display when sample is insufficient (PAR-18)', () => {
    setInputs({
      state: 'ready',
      survey: { ...mockSurvey, insufficientSample: true },
      cohortId: 'cohort-100',
    });
    const instance = component as unknown as {
      canShowDistribution: () => boolean;
      insufficientSample: () => boolean;
    };

    expect(instance.insufficientSample()).toBe(true);
    expect(instance.canShowDistribution()).toBe(false);
  });

  it('prevents distribution display when survey is only available after course close', () => {
    setInputs({
      state: 'ready',
      survey: { ...mockSurvey, availableAfterCourseClose: true },
      cohortId: 'cohort-100',
    });
    const instance = component as unknown as {
      canShowDistribution: () => boolean;
      availableAfterClose: () => boolean;
    };

    expect(instance.availableAfterClose()).toBe(true);
    expect(instance.canShowDistribution()).toBe(false);
  });

  it('generates 5-star distribution chart points', () => {
    setInputs({ state: 'ready', survey: mockSurvey, cohortId: 'cohort-100' });
    const instance = component as unknown as {
      chartPoints: () => { label: string; value: number }[];
    };

    const points = instance.chartPoints();
    expect(points.length).toBe(5);
    expect(points[0].value).toBe(1);
    expect(points[1].value).toBe(2);
    expect(points[2].value).toBe(3);
    expect(points[3].value).toBe(12);
    expect(points[4].value).toBe(17);
  });
});
