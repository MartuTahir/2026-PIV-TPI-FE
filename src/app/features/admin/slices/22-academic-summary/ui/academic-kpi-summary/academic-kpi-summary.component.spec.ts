import { ComponentRef } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import { provideFakeI18n } from '../../../../../../core/i18n/i18n-testing';
import {
  PlatformApprovalRate,
  PlatformRiskDistribution,
} from '../../data-access/academic-summary.models';
import { AcademicKpiSummaryComponent } from './academic-kpi-summary.component';

describe('AcademicKpiSummaryComponent', () => {
  let fixture: ComponentFixture<AcademicKpiSummaryComponent>;
  let componentRef: ComponentRef<AcademicKpiSummaryComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AcademicKpiSummaryComponent],
      providers: [provideFakeI18n()],
    }).compileComponents();

    fixture = TestBed.createComponent(AcademicKpiSummaryComponent);
    componentRef = fixture.componentRef;
  });

  it('renders available approval rate and enrollments', () => {
    const approval: PlatformApprovalRate = {
      status: 'AVAILABLE',
      pct: 88,
      resolvedChallenges: 100,
    };
    const risk: PlatformRiskDistribution = {
      status: 'AVAILABLE',
      enrollments: 200,
      levels: { RED: 10, YELLOW: 30, GREEN: 160 },
    };

    componentRef.setInput('approvalRate', approval);
    componentRef.setInput('riskDistribution', risk);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const stats = host.querySelectorAll('generic-stat');
    expect(stats.length).toBe(5);
  });

  it('handles insufficient sample gracefully', () => {
    const approval: PlatformApprovalRate = {
      status: 'INSUFFICIENT_SAMPLE',
      pct: null,
      resolvedChallenges: null,
    };

    componentRef.setInput('approvalRate', approval);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const stat = host.querySelector('generic-stat');
    expect(stat).toBeTruthy();
  });
});
