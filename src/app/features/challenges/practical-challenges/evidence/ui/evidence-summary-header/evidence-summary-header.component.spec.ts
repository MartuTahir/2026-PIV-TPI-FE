import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { GenericPopover } from '@2026-p4-fe/ui';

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

  const openPopover = (index = 0): void => {
    const popover = fixture.debugElement
      .query(By.css('.summary__integrity'))
      .queryAll(By.directive(GenericPopover))[index].componentInstance as GenericPopover;
    popover.open.set(true);
    fixture.detectChanges();
  };

  it('shows the chain verdict', () => {
    expect(render(summary)).toContain('Cadena continua');
  });

  it('places the capture help beside the evidence heading without changing its accessible name', () => {
    render(summary);
    const host = fixture.nativeElement as HTMLElement;
    const button = host.querySelector(
      'app-help-hint button[aria-label="Ayuda: Qué registra la evidencia"]',
    );
    expect(button).not.toBeNull();
    expect(button?.closest('h1, h2, h3, [role="heading"], generic-title')).toBeNull();
    expect(
      button?.closest('.summary__title-row')?.querySelector('[role="heading"]')?.textContent,
    ).toContain('Evidencia de la sesión');
  });

  it('leaves confidence aggregates and capturer health to the charts', () => {
    const text = render({ ...summary, confidenceCounts: { ATTESTED: 3 } as never });

    expect(text).not.toContain('Conteo por confianza');
    expect(text).not.toContain('Componentes de captura');
    expect((fixture.nativeElement as HTMLElement).querySelector('.summary__grid')).toBeNull();
  });

  it('shows the sessions of the attempt', () => {
    const text = render(summary);
    expect(text).toContain('Sesión 1');
    expect(text).toContain('Dispositivo no informado');
    expect(text).not.toContain('s-1');
    expect(text).not.toContain('intento-1');
    expect(text).toContain('Nombre del alumno no disponible');
  });

  it('uses authorized human-readable identity inputs when available', () => {
    fixture.componentRef.setInput('studentName', 'Alex Example');
    fixture.componentRef.setInput('sessionDevices', { 's-1': 'Windows · Chrome' });
    const text = render(summary);
    expect(text).toContain('Alex Example');
    expect(text).toContain('Windows · Chrome');
    expect(text).not.toContain('no disponible');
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
    expect(text).toContain('Discontinuidad de cadena');
  });

  it('shows an honest empty state when there are no sessions', () => {
    expect(render({ ...summary, sessions: [] })).toContain('no tiene sesiones');
  });

  it('shows an honest empty state when there are no anchors yet', () => {
    render({ ...summary, anchors: [] });
    openPopover();
    expect(document.body.textContent).toContain('no tiene anclajes');
  });

  it('shows the per-day anchor status', () => {
    render(summary);
    openPopover();
    const text = document.body.textContent ?? '';

    expect(text).toContain('2026-01-01');
    expect(text).toContain('Anclaje verificado');
  });

  it('does not restore the removed capturer cards when health is available', () => {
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

    expect(text).not.toContain('Agente de captura');
    expect(text).not.toContain('Captura informada como interrumpida');
    expect(text).not.toContain('capture stopped');
  });

  it('does not add an empty capturer panel', () => {
    expect(render({ ...summary, capturers: [] })).not.toContain('no tiene componentes de captura');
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
    openPopover(1);
    const emitted: string[] = [];
    component.flagClicked.subscribe(flag => emitted.push(flag.code));

    const button = Array.from(document.body.querySelectorAll('button')).find(candidate =>
      (candidate.getAttribute('aria-label') ?? '').includes('Hay diferencias entre la hora'),
    )!;
    button.click();

    expect(emitted).toEqual(['CLOCK_SKEW']);
  });
});
