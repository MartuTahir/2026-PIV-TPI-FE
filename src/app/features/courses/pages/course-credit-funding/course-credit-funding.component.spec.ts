import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { caseConverterInterceptor } from '../../../../core/interceptors/case-converter.interceptor';
import { ToastService } from '../../../../core/services/toast.service';
import {
  FIXTURE_COHORT,
  MANAGED_ECONOMY,
  MY_FUNDING_REQUESTS,
} from '../../../../shared/ai-credits/testing/credit-economy-v2.fixtures';
import { CourseCreditFundingComponent } from './course-credit-funding.component';

const BASE = '/api/llm/v2/credits/courses/' + FIXTURE_COHORT;
const KEYS = '/api/llm/me/provider-credentials';
const KEY = '77777777-7777-4777-8777-777777777777';
const card = (id: string, state: string): Record<string, unknown> => ({
  id,
  provider_key: 'groq',
  display_name: 'Mi Groq',
  configuration: {},
  mask: 'gsk_…1234',
  state,
  created_at: '2026-11-01T00:00:00Z',
  rotated_at: null,
  models: [],
  usage: [],
});

describe('CourseCreditFundingComponent', () => {
  let fixture: ComponentFixture<CourseCreditFundingComponent>;
  let http: HttpTestingController;
  const toast = { success: vi.fn() };

  async function create(canWrite = true): Promise<CourseCreditFundingComponent> {
    await TestBed.configureTestingModule({
      imports: [CourseCreditFundingComponent],
      providers: [
        provideSpanishI18n(),
        provideRouter([]),
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
        { provide: ToastService, useValue: toast },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(CourseCreditFundingComponent);
    fixture.componentRef.setInput('cohortId', FIXTURE_COHORT);
    fixture.componentRef.setInput('canWrite', canWrite);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  async function answerReads(requests: object = MY_FUNDING_REQUESTS): Promise<void> {
    http.expectOne(BASE + '/economy').flush(MANAGED_ECONOMY);
    http.expectOne(BASE + '/funding/requests/me').flush(requests);
    for (const req of http.match(KEYS))
      req.flush({ items: [card(KEY, 'ACTIVE'), card('disabled-key', 'DISABLED')] });
    await fixture.whenStable();
    fixture.detectChanges();
  }

  /** Answers the re-reads a command triggers, once they are sent. */
  async function answerRefresh(): Promise<void> {
    fixture.detectChanges();
    await Promise.resolve();
    TestBed.tick();
    http.expectOne(BASE + '/funding/requests/me').flush(MY_FUNDING_REQUESTS);
    http.expectOne(BASE + '/economy').flush(MANAGED_ECONOMY);
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  beforeEach(() => vi.clearAllMocks());
  afterEach(() => http.verify({ ignoreCancelled: true }));

  it('shows the cohort position, the mode and the own requests without recomputing amounts', async () => {
    const page = await create();
    await answerReads();
    expect(page.modeKey()).toBe('aiCredits.economy.mode.MANAGED');
    expect(text()).toContain('Modo gestionado');
    expect(text()).toContain('Comprometido en Mercado');
    expect(text()).toContain('Disponible para repartir');
    expect(page.rows()).toEqual([
      expect.objectContaining({
        approvalKey: 'aiCredits.economy.approval.PENDING',
        backingKey: 'aiCredits.economy.backing.REVIEW_REQUIRED',
        cancellable: true,
      }),
    ]);
    expect(text()).toContain('Pendiente');
    expect(page.columns().map(column => column.key)).toContain('actions');
  });

  it('offers only active personal keys, by name and mask', async () => {
    const page = await create();
    await answerReads();
    expect(page.keyOptions()).toEqual([{ value: KEY, label: 'Mi Groq · gsk_…1234' }]);
  });

  it('is read-only without write membership: no keys are read and nothing can be sent', async () => {
    const page = await create(false);
    http.expectOne(BASE + '/economy').flush(MANAGED_ECONOMY);
    http.expectOne(BASE + '/funding/requests/me').flush(MY_FUNDING_REQUESTS);
    http.expectNone(KEYS);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(text()).not.toContain('Pedir un aporte');
    expect(page.columns().map(column => column.key)).not.toContain('actions');
    page.credential.set(KEY);
    page.amount.set('1');
    page.evidence.set('ref');
    page.submit();
    http.expectNone(BASE + '/funding/requests');
  });

  it('validates the form before sending and never sends an invalid request', async () => {
    const page = await create();
    await answerReads([]);
    expect(text()).toContain('Todavía no pediste ningún aporte');
    page.submit();
    expect(page.credentialError()).toContain('Elegí la clave');
    expect(page.amountError()).toContain('mayor a cero');
    expect(page.evidenceError()).toContain('Escribí una referencia');
    page.amount.set('1,5');
    expect(page.amountError()).toContain('con punto');
    page.evidence.set('x'.repeat(201));
    expect(page.evidenceError()).toContain('200');
    http.expectNone(BASE + '/funding/requests');
  });

  it('sends the request, says it is pending and reads the list and the position again', async () => {
    const page = await create();
    await answerReads();
    page.credential.set(KEY);
    page.amount.set(' 12.5 ');
    page.evidence.set('Práctico 3');
    page.submit();
    const req = http.expectOne(BASE + '/funding/requests');
    expect(req.request.body).toEqual({
      credential: KEY,
      amount_usd: '12.5',
      evidence: 'Práctico 3',
    });
    req.flush({ id: '66666666-6666-4666-8666-666666666666' });
    expect(toast.success).toHaveBeenCalledWith(
      'Aporte enviado',
      'Quedó pendiente de aprobación; todavía no respalda créditos.',
    );
    // The key is spent: the form is cleared so the same values are not sent twice.
    expect(page.amount()).toBe('');
    expect(page.credential()).toBe('');
    await answerRefresh();
  });

  it('tells why a request was refused and keeps the values to fix them', async () => {
    const page = await create();
    await answerReads();
    page.credential.set(KEY);
    page.amount.set('5');
    page.evidence.set('ref');
    page.submit();
    http
      .expectOne(BASE + '/funding/requests')
      .flush(
        { code: 'credit_funding_credential_unavailable' },
        { status: 409, statusText: 'Conflict' },
      );
    expect(page.failure()).toBe('credential');
    expect(page.amount()).toBe('5');
    fixture.detectChanges();
    expect(text()).toContain('La clave elegida no está disponible o cambió');
    await answerRefresh();
    // Changing a value is a new attempt: the old outcome is dropped.
    page.amount.set('4');
    fixture.detectChanges();
    expect(page.failure()).toBeNull();
  });

  it('keeps the values after a lost answer, so a retry reuses the same key', async () => {
    const page = await create();
    await answerReads();
    page.credential.set(KEY);
    page.amount.set('5');
    page.evidence.set('ref');
    page.submit();
    const first = http.expectOne(BASE + '/funding/requests');
    first.flush({}, { status: 503, statusText: 'Unavailable' });
    expect(page.failure()).toBe('unknownOutcome');
    await answerRefresh();
    page.submit();
    const retry = http.expectOne(BASE + '/funding/requests');
    expect(retry.request.headers.get('Idempotency-Key')).toBe(
      first.request.headers.get('Idempotency-Key'),
    );
    retry.flush({ id: 'x' });
    await answerRefresh();
  });

  it('cancels a pending request with a reason and reads the list again', async () => {
    const page = await create();
    await answerReads();
    page.openCancel(MY_FUNDING_REQUESTS[0].id);
    fixture.detectChanges();
    page.confirmCancel();
    expect(page.cancelEvidenceError()).toContain('Escribí una referencia');
    http.expectNone(BASE + '/funding/cancellations');
    page.cancelEvidence.set('Me equivoqué de monto');
    page.confirmCancel();
    const req = http.expectOne(BASE + '/funding/cancellations');
    expect(req.request.body).toEqual({
      source: MY_FUNDING_REQUESTS[0].id,
      evidence: 'Me equivoqué de monto',
    });
    req.flush({ id: MY_FUNDING_REQUESTS[0].id });
    expect(page.cancelling()).toBeNull();
    expect(toast.success).toHaveBeenCalledWith('Pedido cancelado', expect.any(String));
    await answerRefresh();
  });

  it('does not take a request while the course is in TRACKING and says what is missing', async () => {
    const page = await create();
    http.expectOne(BASE + '/economy').flush({ ...MANAGED_ECONOMY, mode: 'TRACKING' });
    http.expectOne(BASE + '/funding/requests/me').flush([]);
    for (const req of http.match(KEYS)) req.flush({ items: [card(KEY, 'ACTIVE')] });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(page.managed()).toBe(false);
    expect(text()).toContain('Vas a poder pedir un aporte cuando un administrador la active');
    const submit = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      'form button[type="submit"]',
    );
    expect(submit?.disabled).toBe(true);
    page.credential.set(KEY);
    page.amount.set('5');
    page.evidence.set('ref');
    page.submit();
    http.expectNone(BASE + '/funding/requests');
  });

  it('retries a failed read of the keys and keeps what the teacher typed', async () => {
    const page = await create();
    http.expectOne(BASE + '/economy').flush(MANAGED_ECONOMY);
    http.expectOne(BASE + '/funding/requests/me').flush([]);
    http.expectOne(KEYS).flush({ code: 'internal' }, { status: 503, statusText: 'Unavailable' });
    await fixture.whenStable();
    fixture.detectChanges();
    page.amount.set('5');
    page.evidence.set('Práctico 3');
    expect(text()).toContain('No pudimos leer tus claves personales');
    const retry = [
      ...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('button'),
    ].find(button => button.textContent?.includes('Reintentar'));
    retry?.click();
    fixture.detectChanges();
    http.expectOne(KEYS).flush({ items: [card(KEY, 'ACTIVE')] });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(page.keyOptions()).toEqual([{ value: KEY, label: 'Mi Groq · gsk_…1234' }]);
    expect(page.amount()).toBe('5');
    expect(page.evidence()).toBe('Práctico 3');
    expect(text()).not.toContain('No pudimos leer tus claves personales');
  });

  it('shows a failed position read with a retry instead of zeros', async () => {
    await create();
    http
      .expectOne(BASE + '/economy')
      .flush({ code: 'credit_store_unavailable' }, { status: 503, statusText: 'Unavailable' });
    http.expectOne(BASE + '/funding/requests/me').flush([]);
    http.match(KEYS).forEach(req => req.flush({ items: [] }));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(text()).not.toContain('Respaldo total');
    expect(text()).toContain('No tenés claves personales activas');
  });
});
