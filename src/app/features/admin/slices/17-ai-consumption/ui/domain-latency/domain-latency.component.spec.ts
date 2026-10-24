import { TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';

import { DomainLatencyComponent } from './domain-latency.component';

describe('DomainLatencyComponent', () => {
  it('domainLatency_twoDomains_drawsP50AndP95OnOneScaleWithATableAlternative', () => {
    // GIVEN
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
    const fixture = TestBed.createComponent(DomainLatencyComponent);
    fixture.componentRef.setInput('latency', [
      { domain: 'tutor', calls: 40, p50: 900, p95: 2600 },
      { domain: 'open_answer_grader', calls: 8, p50: 1500, p95: 4100 },
    ]);

    // WHEN
    fixture.detectChanges();

    // THEN
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('h2')?.textContent?.trim()).toBe('Latencia por dominio (p50 / p95)');
    const captions = [...host.querySelectorAll('figcaption')].map(item => item.textContent?.trim());
    expect(captions).toEqual([
      'p50 por dominio, en milisegundos',
      'p95 por dominio, en milisegundos',
    ]);
    const rows = [...host.querySelectorAll('tbody tr')].map(row => row.textContent ?? '');
    expect(rows[0]).toContain('Tutor');
    expect(rows[1]).toContain('Corrector de desafíos teóricos');
    expect(rows[1]).toContain('4.100');
  });
});
