import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { type ComponentFixture, TestBed } from '@angular/core/testing';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { caseConverterInterceptor } from '../../../../../../core/interceptors/case-converter.interceptor';
import { formatCreditDecimal } from '../../../../../../shared/ai-credits/data-access/ai-credit-format';
import { PermissionsService } from '../../../../../../core/services/permissions.service';
import { ToastService } from '../../../../../../core/services/toast.service';
import type { CreditFundingSource } from '../../../../../../shared/ai-credits/data-access/credit-economy-v2.models';
import {
  FIXTURE_COHORT,
  MANAGED_ECONOMY,
  READY_ACTIVATION,
} from '../../../../../../shared/ai-credits/testing/credit-economy-v2.fixtures';
import {
  CourseCreditEconomyAdminComponent,
  sourceActions,
} from './course-credit-economy-admin.component';

const BASE = '/api/llm/v2/credits/courses/' + FIXTURE_COHORT;
const TRACKING_ECONOMY = { ...MANAGED_ECONOMY, mode: 'TRACKING', version: 3 };
const PENDING = '33333333-3333-4333-8333-333333333333';
const ACTIVE = '44444444-4444-4444-8444-444444444444';
const FROZEN = '55555555-5555-4555-8555-555555555555';
const wireSource = (id: string, approval: string, backing: string, version = 1): object => ({
  id,
  kind: 'TEACHER',
  responsible: '99999999-9999-4999-8999-999999999999',
  requested: '20000.000',
  funded: approval === 'APPROVED' ? '20000.000' : '0.000',
  approval,
  backing,
  reason: backing === 'FROZEN' ? 'BACKING_INVALID' : null,
  version,
});
const SOURCES = [
  wireSource(PENDING, 'PENDING', 'REVIEW_REQUIRED', 1),
  wireSource(ACTIVE, 'APPROVED', 'ACTIVE', 4),
  wireSource(FROZEN, 'APPROVED', 'FROZEN', 6),
];
const COHORT_LIMIT = {
  id: '88888888-8888-4888-8888-888888888888',
  kind: 'COHORT',
  subject: FIXTURE_COHORT,
  limit: '50000.000',
  used: '20000.000',
  remaining: '30000.000',
  version: 2,
};

describe('CourseCreditEconomyAdminComponent', () => {
  let fixture: ComponentFixture<CourseCreditEconomyAdminComponent>;
  let http: HttpTestingController | undefined;
  const toast = { success: vi.fn() };

  async function create(allowed = true): Promise<CourseCreditEconomyAdminComponent> {
    await TestBed.configureTestingModule({
      imports: [CourseCreditEconomyAdminComponent],
      providers: [
        provideSpanishI18n(),
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
        { provide: ToastService, useValue: toast },
        { provide: PermissionsService, useValue: { can: (): boolean => allowed } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(CourseCreditEconomyAdminComponent);
    fixture.componentRef.setInput('cohortId', FIXTURE_COHORT);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  async function answer(
    options: { activation?: object; limits?: object[]; economy?: object } = {},
  ): Promise<void> {
    backend()
      .expectOne(BASE + '/funding/economy')
      .flush(options.economy ?? TRACKING_ECONOMY);
    backend()
      .expectOne(BASE + '/economy/activation')
      .flush(options.activation ?? READY_ACTIVATION);
    backend()
      .expectOne(BASE + '/funding/sources')
      .flush(SOURCES);
    backend()
      .expectOne(BASE + '/funding/limits')
      .flush(options.limits ?? [COHORT_LIMIT]);
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function rereads(): Promise<void> {
    fixture.detectChanges();
    backend()
      .expectOne(BASE + '/funding/economy')
      .flush(TRACKING_ECONOMY);
    backend()
      .expectOne(BASE + '/economy/activation')
      .flush(READY_ACTIVATION);
    backend()
      .expectOne(BASE + '/funding/sources')
      .flush(SOURCES);
    backend()
      .expectOne(BASE + '/funding/limits')
      .flush([COHORT_LIMIT]);
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  beforeEach(() => {
    vi.clearAllMocks();
    http = undefined;
  });
  afterEach(() => http?.verify({ ignoreCancelled: true }));

  function backend(): HttpTestingController {
    if (!http) throw new Error('create() first');
    return http;
  }

  it('offers each action only where the contract allows it', () => {
    const source = (approval: string, backing: string): CreditFundingSource => ({
      id: 'x',
      kind: 'TEACHER',
      responsible: null,
      requested: '1',
      funded: '0',
      approval,
      backing,
      reason: null,
      version: 1,
    });
    expect(sourceActions(source('PENDING', 'REVIEW_REQUIRED'))).toEqual(['approve', 'reject']);
    expect(sourceActions(source('APPROVED', 'ACTIVE'))).toEqual(['freeze', 'review']);
    expect(sourceActions(source('APPROVED', 'FROZEN'))).toEqual(['reactivate', 'substitute']);
    expect(sourceActions(source('APPROVED', 'RETIRED'))).toEqual([]);
    expect(sourceActions(source('REJECTED', 'RETIRED'))).toEqual([]);
    expect(sourceActions(source('CANCELLED', 'RETIRED'))).toEqual([]);
  });

  it('reads nothing and shows nothing without the course budget administration', async () => {
    await create(false);
    backend().expectNone(() => true);
    expect(text()).toBe('');
  });

  it('shows the position, the diagnosis, the sources and the limit in credits', async () => {
    const page = await create();
    await answer();
    expect(text()).toContain('Modo seguimiento');
    expect(text()).toContain('Versión 3');
    expect(text()).toContain('Comprometido en Mercado');
    expect(page.checks().every(check => check.ok)).toBe(true);
    expect(page.ready()).toBe(true);
    expect(page.rows().map(row => page.actionsOf(row.id))).toEqual([
      ['approve', 'reject'],
      ['freeze', 'review'],
      ['reactivate', 'substitute'],
    ]);
    const credits = (value: string): string => formatCreditDecimal(value, page.i18n.locale());
    expect(text()).toContain(
      `Límite: ${credits('50000.000')} créditos · usado: ${credits('20000.000')} · restante: ${credits('30000.000')}`,
    );
  });

  it('approves a pending source with the versions just read and reads everything again', async () => {
    const page = await create();
    await answer();
    page.prepare(PENDING, 'approve');
    fixture.detectChanges();
    page.confirmSource();
    expect(page.referenceError('source', page.sourceEvidence())).toContain(
      'Escribí una referencia',
    );
    backend().expectNone(BASE + '/funding/decisions');
    page.sourceEvidence.set('Acta 4/2026');
    page.confirmSource();
    const req = backend().expectOne(BASE + '/funding/decisions');
    expect(req.request.body).toEqual({
      source: PENDING,
      approve: true,
      source_version: 1,
      cohort_version: 3,
      evidence: 'Acta 4/2026',
    });
    req.flush({ id: PENDING });
    expect(toast.success).toHaveBeenCalledWith('Cambio registrado');
    expect(page.pending()).toBeNull();
    await rereads();
  });

  it('freezes an active backing and substitutes a frozen one with its own version', async () => {
    const page = await create();
    await answer();
    page.prepare(ACTIVE, 'freeze');
    page.sourceEvidence.set('Clave revocada');
    page.confirmSource();
    const freeze = backend().expectOne(BASE + '/funding/backing');
    expect(freeze.request.body).toEqual({
      source: ACTIVE,
      state: 'FROZEN',
      source_version: 4,
      cohort_version: 3,
      evidence: 'Clave revocada',
    });
    freeze.flush({ id: ACTIVE });
    await rereads();

    page.prepare(FROZEN, 'substitute');
    page.sourceEvidence.set('Fondos de la facultad');
    page.substitutionAmount.set('0');
    page.confirmSource();
    backend().expectNone(BASE + '/funding/substitutions');
    page.substitutionAmount.set(' 4.25 ');
    page.confirmSource();
    const substitution = backend().expectOne(BASE + '/funding/substitutions');
    expect(substitution.request.body).toEqual({
      source: FROZEN,
      amount_usd: '4.25',
      source_version: 6,
      cohort_version: 3,
      evidence: 'Fondos de la facultad',
    });
    substitution.flush({ id: FROZEN });
    await rereads();
  });

  it('says a version conflict, keeps the action open and reads the new versions', async () => {
    const page = await create();
    await answer();
    page.prepare(ACTIVE, 'review');
    page.sourceEvidence.set('Revisión');
    page.confirmSource();
    backend()
      .expectOne(BASE + '/funding/backing')
      .flush({ code: 'credit_state_conflict' }, { status: 409, statusText: 'Conflict' });
    expect(page.failures().source).toBe('conflict');
    expect(page.pending()).toEqual({ id: ACTIVE, action: 'review' });
    await rereads();
    fixture.detectChanges();
    expect(text()).toContain('El estado cambió mientras enviabas');
  });

  it('updates the cohort limit on its own version and creates it on version zero', async () => {
    const page = await create();
    await answer();
    page.limitAmount.set('100');
    page.limitEvidence.set('Resolución 9');
    page.saveLimit();
    const update = backend().expectOne(BASE + '/funding/limits');
    expect(update.request.body).toEqual({
      kind: 'COHORT',
      subject: FIXTURE_COHORT,
      amount_usd: '100',
      version: 2,
      evidence: 'Resolución 9',
    });
    update.flush({ id: COHORT_LIMIT.id });
    expect(toast.success).toHaveBeenCalledWith('Límite registrado');
    fixture.detectChanges();
    backend()
      .expectOne(BASE + '/funding/economy')
      .flush(TRACKING_ECONOMY);
    backend()
      .expectOne(BASE + '/economy/activation')
      .flush(READY_ACTIVATION);
    backend()
      .expectOne(BASE + '/funding/sources')
      .flush(SOURCES);
    backend()
      .expectOne(BASE + '/funding/limits')
      .flush([]);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(text()).toContain('El curso no tiene límite');
    page.limitAmount.set('0');
    page.limitEvidence.set('Cierre');
    page.saveLimit();
    const create0 = backend().expectOne(BASE + '/funding/limits');
    expect(create0.request.body).toMatchObject({ amount_usd: '0', version: 0 });
    create0.flush({ id: 'new' });
    await rereads();
  });

  it('records an institutional contribution on the cohort version', async () => {
    const page = await create();
    await answer();
    page.contribute();
    expect(page.amountError('contribution', page.contributionAmount())).toContain('mayor a cero');
    backend().expectNone(BASE + '/funding/admin-contribution');
    page.contributionAmount.set('10');
    page.contributionEvidence.set('Partida 2026');
    page.contribute();
    const req = backend().expectOne(BASE + '/funding/admin-contribution');
    expect(req.request.body).toEqual({ amount_usd: '10', version: 3, evidence: 'Partida 2026' });
    req.flush({ id: 'c' });
    expect(page.contributionAmount()).toBe('');
    await rereads();
  });

  it('registers the checkpoint and activates only when every precondition is met', async () => {
    const page = await create();
    await answer({ activation: { ...READY_ACTIVATION, drained: false } });
    expect(page.ready()).toBe(false);
    expect(text()).toContain('Todavía no se cumplen todas las condiciones');
    page.checkpointReference.set('cp-1');
    page.registerCheckpoint();
    const checkpoint = backend().expectOne(BASE + '/economy/checkpoint');
    expect(checkpoint.request.body).toEqual({ reference: 'cp-1' });
    checkpoint.flush({ reference: 'cp-1' });
    expect(toast.success).toHaveBeenCalledWith('Checkpoint registrado');
    fixture.detectChanges();
    backend()
      .expectOne(BASE + '/funding/economy')
      .flush(TRACKING_ECONOMY);
    backend()
      .expectOne(BASE + '/economy/activation')
      .flush(READY_ACTIVATION);
    backend()
      .expectOne(BASE + '/funding/sources')
      .flush(SOURCES);
    backend()
      .expectOne(BASE + '/funding/limits')
      .flush([COHORT_LIMIT]);
    await fixture.whenStable();
    expect(page.ready()).toBe(true);
    // The checkpoint reference stays to activate on it.
    expect(page.checkpointReference()).toBe('cp-1');
    page.transitionReference.set('tr-1');
    page.compatibilityReference.set('fe-1');
    page.activationReason.set('Piloto aprobado');
    page.activate();
    const activation = backend().expectOne(BASE + '/economy/activation');
    expect(activation.request.method).toBe('POST');
    expect(activation.request.body).toEqual({
      checkpoint_reference: 'cp-1',
      transition_reference: 'tr-1',
      compatibility_reference: 'fe-1',
      reason: 'Piloto aprobado',
      version: 3,
    });
    activation.flush({ id: 'a' });
    expect(toast.success).toHaveBeenCalledWith('Activación registrada');
    await rereads();
  });

  it('hides the activation forms once the course is managed', async () => {
    await create();
    await answer({
      activation: { ...READY_ACTIVATION, mode: 'MANAGED' },
      economy: MANAGED_ECONOMY,
    });
    expect(text()).toContain('El curso ya está en modo gestionado');
    expect(text()).not.toContain('Activar modo gestionado');
  });

  it('says activation is unavailable when the service does not expose it', async () => {
    await create();
    backend()
      .expectOne(BASE + '/funding/economy')
      .flush(TRACKING_ECONOMY);
    backend()
      .expectOne(BASE + '/economy/activation')
      .flush({ code: 'credit_resource_not_found' }, { status: 404, statusText: 'Not Found' });
    backend()
      .expectOne(BASE + '/funding/sources')
      .flush([]);
    backend()
      .expectOne(BASE + '/funding/limits')
      .flush([]);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(text()).toContain('La activación no está disponible para este curso');
    expect(text()).toContain('El curso no tiene fuentes de respaldo');
  });
});
