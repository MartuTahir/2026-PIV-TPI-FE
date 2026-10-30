import { TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';

import { EvidenceReviewSignalsComponent } from './evidence-review-signals.component';

describe('EvidenceReviewSignalsComponent', () => {
  function render(flags: unknown[]) {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
    const fixture = TestBed.createComponent(EvidenceReviewSignalsComponent);
    fixture.componentRef.setInput('flags', flags);
    fixture.detectChanges();
    return fixture;
  }

  it('sets the priority from behavior signals only and keeps the technical notes collapsed', () => {
    const fixture = render([
      { code: 'UNEXPLAINED_GAP', severity: 'REVIEW', evidenceEventIds: [], detail: null },
      { code: 'CLOCK_SKEW', severity: 'REVIEW', evidenceEventIds: ['event-1'], detail: null },
      { code: 'EGRESS_BLOCKED', severity: 'REVIEW', evidenceEventIds: ['event-2'], detail: null },
    ]);
    const root = fixture.nativeElement as HTMLElement;
    expect(fixture.componentInstance.signals().count).toBe(0);
    expect(fixture.componentInstance.tone()).toBe('info');
    expect(root.textContent).toContain('No se detectaron señales automáticas');
    expect(root.textContent).toContain('Notas técnicas');
    expect(root.textContent).toContain('Tramo sin registros explicativos');
    fixture.destroy();
  });

  it('explains a behavior signal with its numbers and what it does not prove', () => {
    const fixture = render([
      {
        code: 'EXTERNAL_PASTE',
        severity: 'REVIEW',
        category: 'REVIEW_SIGNAL',
        evidenceEventIds: ['event-1'],
        detail: { chars: 800, file: 'Main.java' },
      },
    ]);
    const root = fixture.nativeElement as HTMLElement;
    expect(fixture.componentInstance.signals().count).toBe(1);
    expect(root.textContent).toContain('Pegado grande desde afuera del editor');
    expect(root.textContent).toContain('Pegó 800 caracteres en Main.java.');
    expect(root.textContent).toContain('Qué no prueba');
    expect(root.textContent).not.toContain('Notas técnicas');
    fixture.destroy();
  });
});
