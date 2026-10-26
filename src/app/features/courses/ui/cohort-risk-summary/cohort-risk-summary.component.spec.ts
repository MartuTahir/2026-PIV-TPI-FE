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
import type { CohortRiskSummary } from '../../data-access/cohort-dashboard.models';
import { CohortRiskSummaryComponent } from './cohort-risk-summary.component';

function setSignalInput<T>(inputSignal: unknown, value: T): void {
  const node = (
    inputSignal as Record<symbol, { applyValueToInputSignal: (n: unknown, v: T) => void }>
  )[SIGNAL];
  if (node && typeof node.applyValueToInputSignal === 'function') {
    node.applyValueToInputSignal(node, value);
  }
}

describe('CohortRiskSummaryComponent', () => {
  let fixture: ComponentFixture<CohortRiskSummaryComponent>;
  let component: CohortRiskSummaryComponent;

  const mockRisk: CohortRiskSummary = {
    courseId: 'cohort-1',
    courseApprovalRate: 85.5,
    riskDistribution: {
      GREEN: 25,
      YELLOW: 5,
      RED: 3,
    },
  };

  beforeAll(async () => {
    await resolveComponentResources(() => Promise.resolve(''));
  });

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CohortRiskSummaryComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();

    fixture = TestBed.createComponent(CohortRiskSummaryComponent);
    component = fixture.componentInstance;
  });

  function setInputs(inputs: {
    state: 'loading' | 'error' | 'ready';
    risk?: CohortRiskSummary;
    forbidden?: boolean;
  }): void {
    setSignalInput(component.state, inputs.state);
    setSignalInput(component.risk, inputs.risk);
    setSignalInput(component.forbidden, inputs.forbidden ?? false);
    fixture.detectChanges();
  }

  it('computes approval rate formatted as percentage', () => {
    setInputs({ state: 'ready', risk: mockRisk });
    expect((component as unknown as { approvalRateText: () => string }).approvalRateText()).toBe(
      '85,5%',
    );
  });

  it('returns not available when approval rate is undefined or null', () => {
    setInputs({
      state: 'ready',
      risk: { ...mockRisk, courseApprovalRate: null },
    });
    expect((component as unknown as { approvalRateText: () => string }).approvalRateText()).toBe(
      'No disponible',
    );
  });

  it('computes risk counts correctly from distribution', () => {
    setInputs({ state: 'ready', risk: mockRisk });
    const instance = component as unknown as {
      lowRiskCount: () => number;
      medRiskCount: () => number;
      highRiskCount: () => number;
      totalEvaluated: () => number;
      hasRiskData: () => boolean;
    };
    expect(instance.lowRiskCount()).toBe(25);
    expect(instance.medRiskCount()).toBe(5);
    expect(instance.highRiskCount()).toBe(3);
    expect(instance.totalEvaluated()).toBe(33);
    expect(instance.hasRiskData()).toBe(true);
  });

  it('generates chart points with low, medium, and high risk labels', () => {
    setInputs({ state: 'ready', risk: mockRisk });
    const instance = component as unknown as {
      chartPoints: () => { label: string; value: number }[];
    };
    const points = instance.chartPoints();
    expect(points.length).toBe(3);
    expect(points[0].value).toBe(25);
    expect(points[1].value).toBe(5);
    expect(points[2].value).toBe(3);
  });
});
