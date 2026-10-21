import { TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';

import { EvidenceReviewSignalsComponent } from './evidence-review-signals.component';

describe('EvidenceReviewSignalsComponent', () => {
  it('omits empty event groups while preserving all signal counts and linked groups', () => {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
    const fixture = TestBed.createComponent(EvidenceReviewSignalsComponent);
    fixture.componentRef.setInput('flags', [
      { code: 'UNEXPLAINED_GAP', severity: 'REVIEW', evidenceEventIds: [], detail: null },
      { code: 'CLOCK_SKEW', severity: 'REVIEW', evidenceEventIds: ['event-1'], detail: null },
    ]);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    expect(fixture.componentInstance.signals().count).toBe(2);
    expect(fixture.componentInstance.linkedGroups().map(group => group.code)).toEqual([
      'CLOCK_SKEW',
    ]);
    expect(root.querySelectorAll('generic-disclosure').length).toBe(1);
    expect(root.textContent).not.toContain('No hay eventos individuales vinculados');
    expect(root.textContent).not.toContain('Tramo sin registros explicativos');
    fixture.destroy();
  });
});
