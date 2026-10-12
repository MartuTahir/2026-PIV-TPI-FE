import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { caseConverterInterceptor } from '../../../../../../core/interceptors/case-converter.interceptor';

import { AI_CONSUMPTION_API_BASE } from '../../data-access/ai-consumption.service';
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

/** The same weeks inside a range that covers them whole. */
const WHOLE_WEEKS_BODY = { ...WEEK_BODY, period: { from: '2026-09-28', to: '2026-10-11' } };

/** URL of the timeseries endpoint of the base service. */
const TIMESERIES_URL = `/api${AI_CONSUMPTION_API_BASE}/timeseries`;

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

/** Twelve whole weeks, from 2026-07-20 to 2026-10-11: more than one page of eight. */
const TWELVE_WEEKS_BODY = {
  ...WEEK_BODY,
  period: { from: '2026-07-20', to: '2026-10-11' },
  points: Array.from({ length: 12 }, (_, index) => {
    const start = new Date(Date.UTC(2026, 6, 20 + index * 7));
    const end = new Date(Date.UTC(2026, 6, 26 + index * 7));
    return {
      ...WEEK_BODY.points[0],
      period_start: start.toISOString().slice(0, 10),
      period_end: end.toISOString().slice(0, 10),
      cost_usd: `${index + 1}.0000`,
      is_partial: false,
    };
  }),
};

/** Previous range, asked by months: only its total cost is read. */
const PREVIOUS_BODY = {
  ...WEEK_BODY,
  granularity: 'month',
  points: [{ ...WEEK_BODY.points[0], cost_usd: '4.0000', is_partial: false }],
};

describe('AiConsumptionTimeseriesPageComponent', () => {
  let fixture: ComponentFixture<AiConsumptionTimeseriesPageComponent>;
  let http: HttpTestingController;

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const text = (): string => host().textContent ?? '';

  /** Requests of the shown range; the one of the previous range ends before it starts. */
  function pending(): TestRequest[] {
    const to = fixture.componentInstance.to();
    return http.match(req => req.url === TIMESERIES_URL && req.params.get('to') === to);
  }

  function previousPending(): TestRequest[] {
    const to = fixture.componentInstance.to();
    return http.match(req => req.url === TIMESERIES_URL && req.params.get('to') !== to);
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

  /**
   * Lets the answered request reach the view. The comparison request is answered first: a pending
   * request keeps the app unstable.
   */
  async function afterResponse(previous: object = PREVIOUS_BODY): Promise<void> {
    // The comparison is asked only once the current series has arrived.
    await settle();
    previousPending().forEach(request => request.flush(previous));
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function respond(body: object, previous: object = PREVIOUS_BODY): Promise<void> {
    await settle();
    lastRequest().flush(body);
    await afterResponse(previous);
  }

  async function fail(status: number, body: object): Promise<void> {
    await settle();
    lastRequest().flush(body, { status, statusText: 'Error' });
    await afterResponse();
  }

  async function create(url = '/'): Promise<void> {
    await TestBed.inject(Router).navigateByUrl(url);
    fixture = TestBed.createComponent(AiConsumptionTimeseriesPageComponent);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-12T15:00:00Z'));
    TestBed.configureTestingModule({
      imports: [AiConsumptionTimeseriesPageComponent],
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
        provideSpanishI18n(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    await create();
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

  it('asks the previous range only after the current one has arrived, not alongside it', async () => {
    await settle();
    expect(previousPending()).toHaveLength(0);

    lastRequest().flush(WEEK_BODY);
    await settle();
    const [previous] = previousPending();

    expect(previous.request.params.get('from')).toBe('2026-05-20');
    expect(previous.request.params.get('to')).toBe('2026-07-31');
    expect(previous.request.params.get('granularity')).toBe('month');
  });

  it('shows a loading status while the first request is pending', async () => {
    await settle();

    const status = host().querySelector('generic-spinner [role="status"]');
    expect(status?.getAttribute('aria-label')).toBe('Cargando el consumo de IA…');
    expect(host().querySelector('.results')?.getAttribute('aria-busy')).toBe('true');
  });

  it('leads with the totals of the range and the change against the previous one', async () => {
    await respond(WEEK_BODY);

    const summary = host().querySelector('app-timeseries-summary')?.textContent ?? '';
    expect(summary).toContain('Costo total');
    expect(summary).toContain('US$ 5,00');
    expect(summary).toContain('+25 % frente a 20/05/2026–31/07/2026');
    expect(summary).toContain('412');
    expect(summary).toContain('US$ 0,0121');
  });

  it('says when the previous range had no cost to compare against', async () => {
    await respond(WEEK_BODY, ZERO_BODY);

    expect(text()).toContain('Sin consumo en 20/05/2026–31/07/2026 para comparar');
  });

  /** Opens the detail of the period in row index of the chart and returns its text. */
  function openDetail(index: number): string {
    const row = host().querySelectorAll('app-timeseries-chart .bar-row')[index];
    row.querySelector<HTMLButtonElement>('.bar-toggle button')?.click();
    fixture.detectChanges();
    return host().querySelectorAll('app-timeseries-chart .bar-row')[index].textContent ?? '';
  }

  it('shows no second table: the periods are listed once, in the chart', async () => {
    await respond(WHOLE_WEEKS_BODY);

    expect(host().querySelector('table')).toBeNull();
    expect(text()).not.toContain('Detalle por período');
    expect(host().querySelector('.bar-detail')).toBeNull();
  });

  it('opens the exact figures of one period under its row, with UTC dates', async () => {
    await respond(WHOLE_WEEKS_BODY);

    const first = openDetail(0);
    expect(first).toContain('28/09/2026');
    expect(first).toContain('04/10/2026');
    expect(first).toContain('US$ 1,8000');
    expect(first).toContain('150');
    expect(first).toContain('70.000');
    expect(first).toContain('Cerrado');
    expect(host().querySelectorAll('.bar-detail')).toHaveLength(1);

    expect(openDetail(1)).toContain('Parcial');
  });

  it('marks incomplete periods in the chart labels, not only with color', async () => {
    await respond(WEEK_BODY);

    const rows = Array.from(host().querySelectorAll('app-timeseries-chart .bar-row')).map(row => [
      row.querySelector('.bar-label')?.textContent?.trim(),
      row.querySelector('.bar-amount')?.textContent?.trim(),
    ]);
    expect(rows).toEqual([
      ['28/09 (recortado)', 'US$ 1,80'],
      ['05/10 (parcial)', 'US$ 3,20'],
    ]);
  });

  it('marks a closed period the range cuts as clipped and says what that means', async () => {
    await respond(WEEK_BODY);

    expect(openDetail(0)).toContain('Recortado');
    expect(text()).toContain('solo suma los días de adentro');
  });

  it('tells that amounts are estimated and how, the UTC dates and the domain shown', async () => {
    await respond(WEEK_BODY);

    expect(text()).toContain('Importes estimados');
    expect(text()).toContain('tabla de precios');
    expect(text()).toContain('Fechas en UTC');
    expect(text()).toContain('Dominio: Todos los dominios');
  });

  it('keeps the last answer on screen, dimmed, while new filters load', async () => {
    await respond(WEEK_BODY);

    fixture.componentInstance.setGranularity('month');
    await settle();

    expect(host().querySelector('.data.is-stale')).not.toBeNull();
    expect(host().querySelector('app-timeseries-chart')).not.toBeNull();
    const status = host().querySelector('.refreshing [role="status"]');
    expect(status?.getAttribute('aria-label')).toBe('Actualizando con los filtros nuevos…');
  });

  describe('pagination', () => {
    const chartLabels = (): string[] =>
      Array.from(host().querySelectorAll('app-timeseries-chart .bar-label')).map(
        label => label.textContent?.trim() ?? '',
      );
    it('shows at most 8 periods, with one pager under them', async () => {
      await respond(TWELVE_WEEKS_BODY);

      expect(chartLabels()).toHaveLength(8);
      expect(chartLabels()[0]).toBe('20/07');
      const pagers = host().querySelectorAll('.pagination generic-pagination');
      expect(pagers).toHaveLength(1);
      expect(pagers[0].textContent).toContain('Mostrando');
      expect(pagers[0].textContent).toContain('12');
      expect(pagers[0].textContent).toContain('períodos');
    });

    it('moves to the next page, focuses the heading of the chart and says the range', async () => {
      await respond(TWELVE_WEEKS_BODY);

      fixture.componentInstance.goToPage(1);
      fixture.detectChanges();

      expect(chartLabels()).toEqual(['14/09', '21/09', '28/09', '05/10']);
      expect(document.activeElement?.id).toBe('h-chart');
      expect(host().querySelector('[aria-live="polite"]')?.textContent).toContain(
        'Períodos 9 a 12 de 12',
      );
    });

    it('keeps the length of a bar from page to page, measured against the whole range', async () => {
      await respond(TWELVE_WEEKS_BODY);

      fixture.componentInstance.goToPage(1);
      fixture.detectChanges();

      expect(fixture.componentInstance.chartScale()).toBe(12);
    });

    it('goes back to the first page when a filter changes', async () => {
      await respond(TWELVE_WEEKS_BODY);
      fixture.componentInstance.goToPage(1);

      fixture.componentInstance.setDomain('tutor');
      await settle();
      lastRequest().flush({ ...TWELVE_WEEKS_BODY, domain: 'tutor' });
      await afterResponse();

      expect(fixture.componentInstance.page()).toBe(0);
      expect(chartLabels()[0]).toBe('20/07');
    });

    it('shows no pager when every period fits in one page', async () => {
      await respond(WEEK_BODY);

      expect(host().querySelector('generic-pagination')).toBeNull();
    });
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

  it('keeps the filters in the URL, so the view survives a reload', async () => {
    await respond(WEEK_BODY);

    fixture.componentInstance.setGranularity('day');
    fixture.componentInstance.setDomain('tutor');
    await settle();

    const url = TestBed.inject(Router).url;
    expect(url).toContain('granularity=day');
    expect(url).toContain('domain=tutor');
    expect(url).toContain('from=2026-08-01');
    expect(url).toContain('to=2026-10-12');
  });

  it('opens with the filters of the URL', async () => {
    await create('/?granularity=month&domain=rag&from=2026-01-01&to=2026-06-30&includeNonAi=true');
    await settle();

    const params = lastRequest().request.params;
    expect(params.get('granularity')).toBe('month');
    expect(params.get('domain')).toBe('rag');
    expect(params.get('from')).toBe('2026-01-01');
    expect(params.get('to')).toBe('2026-06-30');
    expect(params.get('include_non_ai')).toBe('true');
  });

  it('ignores a granularity or domain in the URL that does not exist', async () => {
    await create('/?granularity=year&domain=nope');
    await settle();

    const params = lastRequest().request.params;
    expect(params.get('granularity')).toBe('week');
    expect(params.has('domain')).toBe(false);
  });

  it('does not ask for a range longer than 12 months and says why on "Hasta"', async () => {
    await respond(WEEK_BODY);

    fixture.componentInstance.setFrom('2025-10-12');
    fixture.componentInstance.setTo('2026-10-12');
    await settle();

    expect(pending()).toHaveLength(0);
    expect(fixture.componentInstance.toError()).toBe('El rango no puede superar los 12 meses.');
    expect(fixture.componentInstance.fromError()).toBe('');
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
    expect(host().querySelector('app-timeseries-chart')).toBeNull();
    expect(host().querySelector('app-timeseries-summary')).toBeNull();
  });

  const retryButton = (): HTMLButtonElement | undefined =>
    Array.from(host().querySelectorAll('button')).find(button =>
      button.textContent?.includes('Reintentar'),
    );

  it('shows the 422 of the server, naming the filter it refused', async () => {
    await fail(422, { status: 422, error: 'invalid_parameter', parameter: 'to' });

    expect(text()).toContain('Revisá el filtro «to»: no es válido.');
    expect(host().querySelector('app-timeseries-chart')).toBeNull();
  });

  it('holds the retry of a 503 for the time the service asked', async () => {
    await fail(503, { status: 503, error: 'dependency_unavailable', retry_after: 30 });

    expect(text()).toContain('Podés reintentar en 30 segundos.');
    expect(retryButton()?.disabled).toBe(true);
  });

  it('asks again when the admin retries a 503', async () => {
    await fail(503, { status: 503, error: 'dependency_unavailable' });

    retryButton()?.click();
    await settle();
    expect(pending()).toHaveLength(1);
  });

  it('writes only a valid range in the URL while a date is being typed', async () => {
    await respond(WEEK_BODY);

    fixture.componentInstance.setTo('0002-10-12');
    await settle();

    expect(TestBed.inject(Router).url).toContain('to=2026-10-12');
  });
});
