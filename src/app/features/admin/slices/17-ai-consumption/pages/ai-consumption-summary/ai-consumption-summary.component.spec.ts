import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { ApplicationRef } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { vi } from 'vitest';

import { GenericSelect } from '@2026-p4-fe/ui';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { caseConverterInterceptor } from '../../../../../../core/interceptors/case-converter.interceptor';

import { AiConsumptionSummaryComponent } from './ai-consumption-summary.component';

const SUMMARY_URL = '/api/llm/admin/consumption/summary';

/** The summary as the service sends it: snake_case on the wire, amounts as text. */
function wireSummary(calls = 12345): Record<string, unknown> {
  return {
    period: { from: '2026-10-01', to: '2026-10-12' },
    include_non_ai: false,
    month: {
      month: '2026-10',
      cost_usd: '16.7500',
      calls,
      tokens_in: 1234567,
      tokens_out: 89012,
      ceiling_usd: '50.0000',
      ceiling_used_pct: '33.50',
      projected_close_usd: '33.1000',
      is_partial: true,
    },
    balance: { funded_usd: '100.0000', consumed_usd: '62.2500', remaining_usd: '37.7500' },
    estimated: true,
  };
}

describe('AiConsumptionSummaryComponent', () => {
  let fixture: ComponentFixture<AiConsumptionSummaryComponent>;
  let controller: HttpTestingController;

  beforeEach(() => {
    // GIVEN the 12th of October 2026, 15:00 UTC
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(Date.UTC(2026, 9, 12, 15, 0, 0)));
    TestBed.configureTestingModule({
      imports: [AiConsumptionSummaryComponent],
      providers: [
        provideSpanishI18n(),
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    controller.verify();
    vi.useRealTimers();
  });

  /** Renders the page and lets its resource send the request. */
  function open(): void {
    fixture = TestBed.createComponent(AiConsumptionSummaryComponent);
    fixture.detectChanges();
    TestBed.tick();
  }

  /** Lets the page publish the answer it just received. */
  async function settle(): Promise<void> {
    TestBed.tick();
    await TestBed.inject(ApplicationRef).whenStable();
    fixture.detectChanges();
  }

  function expectSummary(): TestRequest {
    const request = controller.expectOne(candidate => candidate.url === SUMMARY_URL);
    expect(request.request.method).toBe('GET');
    return request;
  }

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const select = (): GenericSelect =>
    fixture.debugElement.query(By.directive(GenericSelect)).componentInstance as GenericSelect;
  const busy = (): string | null =>
    element().querySelector('section.summary')?.getAttribute('aria-busy') ?? null;

  it('asks for the month in course without dates, so the service measures up to today', () => {
    // GIVEN
    // WHEN the page opens
    open();

    // THEN
    const request = expectSummary();
    expect(request.request.params.get('include_non_ai')).toBe('false');
    expect(request.request.params.has('from')).toBe(false);
    expect(request.request.params.has('to')).toBe(false);
    request.flush(wireSummary());
  });

  it('explains the page and each block with one help beside its heading', async () => {
    // GIVEN
    // WHEN the page shows the month
    open();
    expectSummary().flush(wireSummary());
    await settle();

    // THEN
    const buttons = Array.from(
      element().querySelectorAll<HTMLButtonElement>('app-help-hint button[aria-haspopup]'),
    );
    expect(buttons.map(button => button.getAttribute('aria-label'))).toEqual([
      'Ayuda: Resumen del mes',
      'Ayuda: Datos del mes',
      'Ayuda: Uso del techo mensual',
      'Ayuda: Saldo total de proveedores',
    ]);
    for (const button of buttons) {
      expect(button.closest('h1, h2, h3, [role="heading"]')).toBeNull();
    }
  });

  it('opens with its own title and groups the filters in a fieldset with a legend', async () => {
    // GIVEN
    // WHEN
    open();
    expectSummary().flush(wireSummary());
    await settle();

    // THEN the native fieldset names the group, there is no role on a div
    expect(element().querySelector('generic-title')?.textContent).toContain('Resumen del mes');
    expect(element().querySelector('fieldset.filters legend')?.textContent).toContain(
      'Filtros del resumen',
    );
    expect(element().querySelector('[role="group"]')).toBeNull();
    expect(select().label()).toBe('Mes');
  });

  it('render_filtersLegend_hidesItWithTheKitScreenReaderClass', async () => {
    // GIVEN
    // WHEN
    open();
    expectSummary().flush(wireSummary());
    await settle();

    // THEN the legend is hidden on screen with the kit class, not a local copy, and still named
    const legend = element().querySelector('fieldset.filters legend');
    expect(legend?.classList.contains('tpi-sr-only')).toBe(true);
    expect(legend?.classList.contains('visually-hidden')).toBe(false);
  });

  it('has a single first-level heading and skips no level, since the shell brings none', async () => {
    // GIVEN the month on screen
    open();
    expectSummary().flush(wireSummary());

    // WHEN the page settles
    await settle();

    // THEN the title is the only h1 and each of the three blocks is an h2
    const levels = Array.from(element().querySelectorAll('[role="heading"]')).map(heading =>
      Number(heading.getAttribute('aria-level')),
    );
    expect(levels).toEqual([1, 2, 2, 2]);
  });

  it('marks the screen as busy while the summary loads and shows a skeleton of it', async () => {
    // GIVEN a request still in flight
    open();

    // WHEN it is not answered yet
    // THEN
    expect(busy()).toBe('true');
    expect(element().querySelector('generic-skeleton')).not.toBeNull();

    // AND once it is answered
    expectSummary().flush(wireSummary());
    await settle();
    expect(busy()).toBe('false');
    expect(element().querySelector('generic-skeleton')).toBeNull();
  });

  it('shows the cost of the month, the usage of the ceiling and the balance of the providers', async () => {
    // GIVEN
    open();

    // WHEN the service answers
    expectSummary().flush(wireSummary());
    await settle();

    // THEN
    expect(element().querySelector('app-month-metrics')).not.toBeNull();
    expect(element().querySelector('app-ceiling-usage')).not.toBeNull();
    expect(element().querySelector('app-funds-balance')).not.toBeNull();
    expect(element().textContent).toContain('US$ 16,75');
    expect(element().textContent).toContain('Uso normal');
    expect(element().textContent).toContain('US$ 100,00');
  });

  it('labels the amounts as estimated while loading and once loaded', async () => {
    // GIVEN
    open();

    // WHEN
    const whileLoading = element().querySelector('app-estimated-amounts-note');
    expectSummary().flush(wireSummary());
    await settle();

    // THEN
    expect(whileLoading).not.toBeNull();
    expect(element().textContent).toContain('Importes estimados');
  });

  it('says there is no usage when the month had no calls, instead of showing zeros', async () => {
    // GIVEN
    open();

    // WHEN the service answers a month without calls
    expectSummary().flush(wireSummary(0));
    await settle();

    // THEN
    expect(element().textContent).toContain('Sin consumo en este mes');
    expect(element().querySelector('app-month-metrics')).toBeNull();
  });

  it('only suggests another month when the month had no calls, since the checkbox is gone', async () => {
    // GIVEN
    open();

    // WHEN the service answers a month without calls
    expectSummary().flush(wireSummary(0));
    await settle();

    // THEN it does not point to a way of counting the courses without AI that no longer exists
    expect(element().textContent).toContain('Probá con otro mes');
    expect(element().textContent).not.toContain('cursos sin IA');
  });

  it('shows the failure of the service and offers a retry that asks again', async () => {
    // GIVEN the service is down
    open();
    expectSummary().flush(
      { status: 503, error: 'dependency_unavailable' },
      { status: 503, statusText: 'Service Unavailable' },
    );
    await settle();
    expect(element().textContent).toContain('El servicio de IA no responde');

    // WHEN the admin retries
    element().querySelector<HTMLButtonElement>('[action] button')?.click();
    TestBed.tick();

    // THEN it asks again, and shows the data when the service is back
    expectSummary().flush(wireSummary());
    await settle();
    expect(element().querySelector('app-month-metrics')).not.toBeNull();
  });

  it('offers the current month and the eleven before it, newest first, with the current one chosen', () => {
    // GIVEN
    // WHEN
    open();
    expectSummary().flush(wireSummary());

    // THEN
    const options = select().options();
    expect(options.length).toBe(12);
    expect(options[0]).toEqual({ value: '2026-10', label: 'Octubre de 2026' });
    expect(options[1].value).toBe('2026-09');
    expect(options[11].value).toBe('2025-11');
    expect(select().value()).toBe('2026-10');
  });

  it('asks for the whole month when the admin picks a past one', async () => {
    // GIVEN the current month already on screen
    open();
    expectSummary().flush(wireSummary());
    await settle();

    // WHEN the admin picks September
    select().value.set('2026-09');
    TestBed.tick();

    // THEN
    const request = expectSummary();
    expect(request.request.params.get('from')).toBe('2026-09-01');
    expect(request.request.params.get('to')).toBe('2026-09-30');
    expect(request.request.params.get('include_non_ai')).toBe('false');
    request.flush(wireSummary());
  });

  it('offers no checkbox for the courses without AI, which it always leaves out', async () => {
    // GIVEN
    // WHEN
    open();
    expectSummary().flush(wireSummary());
    await settle();

    // THEN the month is the only filter, and nothing asks to count the courses without AI
    expect(element().querySelector('generic-checkbox')).toBeNull();
    expect(element().querySelector('input[type="checkbox"]')).toBeNull();
    expect(element().textContent).not.toContain('Incluir cursos sin IA');
  });
});
