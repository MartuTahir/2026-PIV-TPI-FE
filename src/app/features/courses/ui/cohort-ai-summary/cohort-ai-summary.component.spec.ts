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
import type { CourseAiSummary } from '../../data-access/course-ai-consumption.models';
import { CohortAiSummaryComponent } from './cohort-ai-summary.component';

function setSignalInput<T>(inputSignal: unknown, value: T): void {
  const node = (
    inputSignal as Record<symbol, { applyValueToInputSignal: (n: unknown, v: T) => void }>
  )[SIGNAL];
  if (node && typeof node.applyValueToInputSignal === 'function') {
    node.applyValueToInputSignal(node, value);
  }
}

describe('CohortAiSummaryComponent', () => {
  let fixture: ComponentFixture<CohortAiSummaryComponent>;
  let component: CohortAiSummaryComponent;

  const mockAi: CourseAiSummary = {
    courseCohortId: 'cohort-1',
    calls: 120,
    tokensIn: 30000,
    tokensOut: 15000,
    costUsd: '1.45',
    providers: [
      {
        provider: 'OPENAI',
        calls: 80,
        tokensIn: 20000,
        tokensOut: 10000,
        costUsd: '1.00',
      },
      {
        provider: 'ANTHROPIC',
        calls: 40,
        tokensIn: 10000,
        tokensOut: 5000,
        costUsd: '0.45',
      },
    ],
  };

  beforeAll(async () => {
    await resolveComponentResources(() => Promise.resolve(''));
  });

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CohortAiSummaryComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();

    fixture = TestBed.createComponent(CohortAiSummaryComponent);
    component = fixture.componentInstance;
  });

  function setInputs(inputs: {
    state: 'loading' | 'error' | 'ready';
    aiSummary?: CourseAiSummary;
    forbidden?: boolean;
  }): void {
    setSignalInput(component.state, inputs.state);
    setSignalInput(component.aiSummary, inputs.aiSummary);
    setSignalInput(component.forbidden, inputs.forbidden ?? false);
    fixture.detectChanges();
  }

  it('computes total calls, tokens, and formatted cost accurately', () => {
    setInputs({ state: 'ready', aiSummary: mockAi });
    const instance = component as unknown as {
      calls: () => number;
      totalTokens: () => number;
      costFormatted: () => string;
      hasUsage: () => boolean;
    };

    expect(instance.calls()).toBe(120);
    expect(instance.totalTokens()).toBe(45000);
    expect(instance.costFormatted()).toBe('$1.45');
    expect(instance.hasUsage()).toBe(true);
  });

  it('returns default zero values when aiSummary is missing', () => {
    setInputs({ state: 'ready', aiSummary: undefined });
    const instance = component as unknown as {
      calls: () => number;
      totalTokens: () => number;
      costFormatted: () => string;
      hasUsage: () => boolean;
    };

    expect(instance.calls()).toBe(0);
    expect(instance.totalTokens()).toBe(0);
    expect(instance.costFormatted()).toBe('$0.00');
    expect(instance.hasUsage()).toBe(false);
  });

  it('generates chart points per provider', () => {
    setInputs({ state: 'ready', aiSummary: mockAi });
    const instance = component as unknown as {
      chartPoints: () => { label: string; value: number }[];
    };

    const points = instance.chartPoints();
    expect(points.length).toBe(2);
    expect(points[0]).toEqual({ label: 'OPENAI', value: 80 });
    expect(points[1]).toEqual({ label: 'ANTHROPIC', value: 40 });
  });
});
