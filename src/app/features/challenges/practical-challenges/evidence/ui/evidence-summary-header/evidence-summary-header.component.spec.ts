import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { EvidenceSummary } from '../../evidence-panel.models';
import { EvidenceSummaryHeaderComponent } from './evidence-summary-header.component';

/** A summary with every block populated, as CON-502 defines it. */
const summary: EvidenceSummary = {
  attemptId: 'intento-1',
  sessions: [
    {
      sessionId: 's-1',
      state: 'ENDED',
      startedAt: '2026-01-01T00:00:00Z',
      endedAt: '2026-01-01T01:00:00Z',
      chainVerdict: 'OK',
    },
  ],
  chainVerdict: 'OK',
  gaps: [],
  flags: [],
  capturers: [],
  confidenceCounts: { ATTESTED: 2, CORROBORATED: 1, CLIENT_REPORTED: 0 },
  anchors: [{ day: '2026-01-01', status: 'VERIFIED' }],
};

/**
 * The summary header of DSH-002: it presents sessions, chain verdict, counts,
 * anchors and capturers without a score or a verdict about the student.
 */
describe('EvidenceSummaryHeaderComponent', () => {
  let fixture: ComponentFixture<EvidenceSummaryHeaderComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [EvidenceSummaryHeaderComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(EvidenceSummaryHeaderComponent);
  });

  const render = (value: EvidenceSummary): string => {
    fixture.componentRef.setInput('summary', value);
    fixture.detectChanges();
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  };

  it('shows the chain verdict', () => {
    expect(render(summary)).toContain('OK');
  });

  it('counts the three confidence labels even when one is absent (DSH-002)', () => {
    // CORROBORATED is omitted by the backend; the header must still show a 0.
    const text = render({ ...summary, confidenceCounts: { ATTESTED: 3 } as never });

    expect(text).toContain('Comprobado por el servidor');
    expect(text).toContain('Coincide con evidencia comprobada');
    expect(text).toContain('Declarado por el equipo del alumno');
  });

  it('shows the sessions of the attempt', () => {
    expect(render(summary)).toContain('s-1');
  });

  it('shows the per-session chain verdict, distinct from the aggregate (CON open point 13)', () => {
    const text = render({
      ...summary,
      sessions: [
        { ...summary.sessions[0], chainVerdict: 'OK' },
        {
          sessionId: 's-2',
          state: 'ACTIVE',
          startedAt: '2026-01-01T01:05:00Z',
          endedAt: null,
          chainVerdict: 'BREAK',
        },
      ],
    });

    // The aggregate verdict stays 'OK', so 'BREAK' can only come from the badge
    // of the second session.
    expect(text).toContain('BREAK');
  });

  it('shows an honest empty state when there are no sessions', () => {
    expect(render({ ...summary, sessions: [] })).toContain('no tiene sesiones');
  });

  it('shows an honest empty state when there are no anchors yet', () => {
    expect(render({ ...summary, anchors: [] })).toContain('no tiene anclajes');
  });

  it('shows the per-day anchor status', () => {
    const text = render(summary);

    expect(text).toContain('2026-01-01');
    expect(text).toContain('VERIFIED');
  });

  it('renders the capturer health, including the reason when reported', () => {
    const text = render({
      ...summary,
      capturers: [
        { component: 'AGENT', state: 'ACTIVE', reason: null, observedAt: '2026-01-01T00:00:00Z' },
        {
          component: 'IDE',
          state: 'INTERRUPTED',
          reason: 'capture stopped',
          observedAt: '2026-01-01T00:00:00Z',
        },
      ],
    });

    expect(text).toContain('AGENT');
    expect(text).toContain('IDE');
    expect(text).toContain('INTERRUPTED');
    expect(text).toContain('capture stopped');
  });

  it('shows an honest empty state when no capturer reported', () => {
    expect(render({ ...summary, capturers: [] })).toContain('no tiene componentes de captura');
  });

  it('re-emits a flag click so the container can scroll to the evidence', () => {
    const component = fixture.componentInstance;
    fixture.componentRef.setInput('summary', {
      ...summary,
      flags: [
        { code: 'CLOCK_SKEW', severity: 'REVIEW', evidenceEventIds: ['evt-1'], detail: null },
      ],
    });
    fixture.detectChanges();
    const emitted: string[] = [];
    component.flagClicked.subscribe(flag => emitted.push(flag.code));

    const button = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('button'),
    ).find(candidate =>
      (candidate.getAttribute('aria-label') ?? '').includes('El reloj del equipo'),
    )!;
    button.click();

    expect(emitted).toEqual(['CLOCK_SKEW']);
  });
});
