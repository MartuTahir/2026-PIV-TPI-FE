import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { caseConverterInterceptor } from '../../../../../../core/interceptors/case-converter.interceptor';

import { TIMESERIES_ENDPOINT } from '../../data-access/ai-consumption-timeseries.service';
import { AiConsumptionTimeseriesPageComponent } from './ai-consumption-timeseries-page.component';

/** Body exactly as llm-service sends it (snake_case), from its `timeseries-week.json` example. */
const WEEK_BODY = {
  granularity: 'week',
  timezone: 'UTC',
  domain: null,
  period: { from: '2026-10-01', to: '2026-10-10' },
  include_non_ai: false,
  estimated: true,
  points: [
    {
      period_start: '2026-09-28',
      period_end: '2026-10-04',
      cost_usd: '1.8000',
      calls: 150,
      tokens_in: 70000,
      tokens_out: 24000,
      is_partial: false,
    },
    {
      period_start: '2026-10-05',
      period_end: '2026-10-11',
      cost_usd: '3.2000',
      calls: 262,
      tokens_in: 113200,
      tokens_out: 37400,
      is_partial: true,
    },
  ],
};

const ZERO_BODY = {
  ...WEEK_BODY,
  points: WEEK_BODY.points.map(point => ({
    ...point,
    cost_usd: '0.0000',
    calls: 0,
    tokens_in: 0,
    tokens_out: 0,
  })),
};

describe('AiConsumptionTimeseriesPageComponent', () => {
  let fixture: ComponentFixture<AiConsumptionTimeseriesPageComponent>;
  let http: HttpTestingController;

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const text = (): string => host().textContent ?? '';

  function pending(): TestRequest[] {
    return http.match(req => req.url === `/api${TIMESERIES_ENDPOINT}`);
  }

  function lastRequest(): TestRequest {
    const requests = pending();
    expect(requests.length).toBeGreaterThan(0);
    return requests[requests.length - 1];
  }

  /** Runs the effects and renders. Never awaits stability: a pending request keeps the app unstable. */
  async function settle(): Promise<void> {
    TestBed.tick();
    await new Promise(resolve => setTimeout(resolve));
    fixture.detectChanges();
  }

  /** Lets the answered request reach the view. */
  async function afterResponse(): Promise<void> {
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function respond(body: object): Promise<void> {
    await settle();
    lastRequest().flush(body);
    await afterResponse();
  }

  async function fail(status: number, body: object): Promise<void> {
    await settle();
    lastRequest().flush(body, { status, statusText: 'Error' });
    await afterResponse();
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-12T15:00:00Z'));
    TestBed.configureTestingModule({
      imports: [AiConsumptionTimeseriesPageComponent],
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
        provideSpanishI18n(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AiConsumptionTimeseriesPageComponent);
    fixture.detectChanges();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('opens with weeks of the last three months, for every domain', async () => {
    await settle();
    const params = lastRequest().request.params;

    expect(params.get('granularity')).toBe('week');
    expect(params.get('from')).toBe('2026-08-01');
    expect(params.get('to')).toBe('2026-10-12');
    expect(params.get('include_non_ai')).toBe('false');
    expect(params.has('domain')).toBe(false);
  });

  it('shows a loading status while the request is pending', async () => {
    await settle();

    const status = host().querySelector('generic-spinner [role="status"]');
    expect(status?.getAttribute('aria-label')).toBe('Cargando la evolución del consumo…');
    expect(host().querySelector('.results')?.getAttribute('aria-busy')).toBe('true');
  });

  it('shows each period in a table, with UTC dates and the exact cost', async () => {
    await respond(WEEK_BODY);

    const rows = Array.from(host().querySelectorAll('tbody tr')).map(row => row.textContent ?? '');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toContain('28/09/2026');
    expect(rows[0]).toContain('04/10/2026');
    expect(rows[0]).toContain('US$ 1,80');
    expect(rows[0]).toContain('Cerrado');
    expect(rows[1]).toContain('US$ 3,20');
    expect(rows[1]).toContain('Parcial');
  });

  it('marks the running period as partial in the chart labels, not only with color', async () => {
    await respond(WEEK_BODY);

    const rows = Array.from(host().querySelectorAll('app-timeseries-chart .bar-row')).map(row => [
      row.querySelector('.bar-label')?.textContent?.trim(),
      row.querySelector('.bar-amount')?.textContent?.trim(),
    ]);
    expect(rows).toEqual([
      ['28/09', 'US$ 1,80'],
      ['05/10 (parcial)', 'US$ 3,20'],
    ]);
  });

  it('tells the time zone, the domain shown and that amounts are estimated', async () => {
    await respond(WEEK_BODY);

    expect(text()).toContain('Zona horaria: UTC');
    expect(text()).toContain('Dominio: Todos los dominios');
    expect(text()).toContain('Importes estimados');
  });

  it('sends the chosen domain and leaves it out again for every domain', async () => {
    await respond(WEEK_BODY);

    fixture.componentInstance.setDomain('tutor');
    await settle();
    const tutor = lastRequest();
    expect(tutor.request.params.get('domain')).toBe('tutor');
    tutor.flush({ ...WEEK_BODY, domain: 'tutor' });
    await afterResponse();
    expect(text()).toContain('Dominio: Tutor');

    fixture.componentInstance.setDomain('');
    await settle();
    expect(lastRequest().request.params.has('domain')).toBe(false);
  });

  it('always sends the granularity the admin picks', async () => {
    await respond(WEEK_BODY);

    fixture.componentInstance.setGranularity('month');
    await settle();

    expect(lastRequest().request.params.get('granularity')).toBe('month');
  });

  it('does not ask for a range longer than 12 months and says why', async () => {
    await respond(WEEK_BODY);

    fixture.componentInstance.setFrom('2025-10-12');
    fixture.componentInstance.setTo('2026-10-12');
    await settle();

    expect(pending()).toHaveLength(0);
    expect(text()).toContain('El rango no puede superar los 12 meses.');
  });

  it('asks for a range of exactly 12 months', async () => {
    await respond(WEEK_BODY);

    fixture.componentInstance.setFrom('2025-10-12');
    fixture.componentInstance.setTo('2026-10-11');
    await settle();

    const params = lastRequest().request.params;
    expect(params.get('from')).toBe('2025-10-12');
    expect(params.get('to')).toBe('2026-10-11');
  });

  it('says there is no consumption when every period is zero', async () => {
    await respond(ZERO_BODY);

    expect(text()).toContain('No hay consumo en el rango');
    expect(host().querySelector('app-timeseries-table')).toBeNull();
  });

  it('shows the 422 of the server even when the range passed the local check', async () => {
    await fail(422, { status: 422, error: 'invalid_parameter', parameter: 'to' });

    expect(text()).toContain('El servidor no aceptó el rango de fechas');
  });

  it('offers to retry a 503 and says how long to wait', async () => {
    await fail(503, { status: 503, error: 'dependency_unavailable', retry_after: 30 });

    expect(text()).toContain('Reintentá en 30 segundos');
    const retry = Array.from(host().querySelectorAll('button')).find(button =>
      button.textContent?.includes('Reintentar'),
    );
    expect(retry).toBeDefined();

    retry?.click();
    await settle();
    expect(pending()).toHaveLength(1);
  });
});
