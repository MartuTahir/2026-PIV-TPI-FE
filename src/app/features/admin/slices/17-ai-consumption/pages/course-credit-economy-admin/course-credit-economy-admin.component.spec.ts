import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { type ComponentFixture, TestBed } from '@angular/core/testing';

import { NEVER, type Observable } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { caseConverterInterceptor } from '../../../../../../core/interceptors/case-converter.interceptor';
import { formatCreditDecimal } from '../../../../../../shared/ai-credits/data-access/ai-credit-format';
import { MiniProfileService } from '../../../../../../core/services/mini-profile.service';
import { PermissionsService } from '../../../../../../core/services/permissions.service';
import { ToastService } from '../../../../../../core/services/toast.service';
import { ChatPeopleNamesService } from '../../../../../chat/data-access/chat-people-names.service';
import { formatUsd } from '../../data-access/decimal-usd';
import type { CreditFundingSource } from '../../../../../../shared/ai-credits/data-access/credit-economy-v2.models';
import {
  FIXTURE_COHORT,
  MANAGED_ECONOMY,
  READY_ACTIVATION,
} from '../../../../../../shared/ai-credits/testing/credit-economy-v2.fixtures';
import {
  CourseCreditEconomyAdminComponent,
  institutionalUsd,
  reducesInstitutional,
  sourceActions,
  sourceActionsIn,
  sourceReference,
} from './course-credit-economy-admin.component';

const BASE = '/api/llm/v2/credits/courses/' + FIXTURE_COHORT;
const TRACKING_ECONOMY = { ...MANAGED_ECONOMY, mode: 'TRACKING', version: 3 };
/** The same cohort once MANAGED: 20000 institutional credits, that is USD 0.2. */
const MANAGED_ADMIN = { ...MANAGED_ECONOMY, version: 3 };
const RESPONSIBLE = '99999999-9999-4999-8999-999999999999';
const PENDING = '33333333-3333-4333-8333-333333333333';
const ACTIVE = '44444444-4444-4444-8444-444444444444';
const FROZEN = '55555555-5555-4555-8555-555555555555';
const wireSource = (id: string, approval: string, backing: string, version = 1): object => ({
  id,
  kind: 'TEACHER',
  responsible: RESPONSIBLE,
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
  /** Economy the reads answer with, kept for the rereads after each command. */
  let economy: object = TRACKING_ECONOMY;
  const toast = { success: vi.fn() };

  /**
   * @param allowed whether the session holds the panel and every funding capability.
   * @param denied capabilities to leave out, as Identity does while it has not granted them.
   */
  async function create(
    allowed = true,
    denied: readonly string[] = [],
  ): Promise<CourseCreditEconomyAdminComponent> {
    await TestBed.configureTestingModule({
      imports: [CourseCreditEconomyAdminComponent],
      providers: [
        provideSpanishI18n(),
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
        { provide: ToastService, useValue: toast },
        {
          provide: PermissionsService,
          useValue: {
            can: (capability: string): boolean => allowed && !denied.includes(capability),
          },
        },
        // The responsible is named from the directory; no profile request leaves the test.
        {
          provide: ChatPeopleNamesService,
          useValue: {
            request: (): void => undefined,
            nameOf: (id: string): string | null => (id === RESPONSIBLE ? 'Ana Pérez' : null),
          },
        },
        { provide: MiniProfileService, useValue: { get: (): Observable<never> => NEVER } },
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
    economy = options.economy ?? TRACKING_ECONOMY;
    backend()
      .expectOne(BASE + '/economy')
      .flush(economy);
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

  async function rereads(limits: object[] = [COHORT_LIMIT]): Promise<void> {
    fixture.detectChanges();
    backend()
      .expectOne(BASE + '/economy')
      .flush(economy);
    backend()
      .expectOne(BASE + '/economy/activation')
      .flush(READY_ACTIVATION);
    backend()
      .expectOne(BASE + '/funding/sources')
      .flush(SOURCES);
    backend()
      .expectOne(BASE + '/funding/limits')
      .flush(limits);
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
    // The service refuses everything but a rejection before MANAGED.
    expect(sourceActionsIn(source('PENDING', 'REVIEW_REQUIRED'), false)).toEqual(['reject']);
    expect(sourceActionsIn(source('APPROVED', 'ACTIVE'), false)).toEqual([]);
    expect(sourceActionsIn(source('APPROVED', 'FROZEN'), false)).toEqual([]);
    expect(sourceActionsIn(source('APPROVED', 'FROZEN'), true)).toEqual([
      'reactivate',
      'substitute',
    ]);
  });

  it('reads the institutional total as USD and tells when a new total lowers it', () => {
    expect(institutionalUsd('20000.000')).toBe('0.2');
    expect(institutionalUsd('0.000')).toBe('0');
    expect(institutionalUsd('1234567890')).toBe('12345.6789');
    expect(institutionalUsd('-150.5')).toBe('-0.001505');
    expect(institutionalUsd('n/a')).toBeNull();
    expect(reducesInstitutional('0.1', '20000.000')).toBe(true);
    expect(reducesInstitutional('0.2', '20000.000')).toBe(false);
    expect(reducesInstitutional('10', '20000.000')).toBe(false);
    expect(reducesInstitutional('0.1', 'n/a')).toBe(false);
    expect(sourceReference(PENDING)).toBe('33333333');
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
    // TRACKING: only a rejection, and the screen says what activation unlocks.
    expect(page.rows().map(row => page.actionsOf(row.id))).toEqual([['reject'], [], []]);
    expect(text()).toContain('El curso sigue en modo seguimiento');
    const credits = (value: string): string => formatCreditDecimal(value, page.i18n.locale());
    expect(text()).toContain(
      `Límite: ${credits('50000.000')} créditos · usado: ${credits('20000.000')} · restante: ${credits('30000.000')}`,
    );
  });

  it('offers every action of the contract once the course is MANAGED', async () => {
    const page = await create();
    await answer({ economy: MANAGED_ADMIN });
    expect(page.rows().map(row => page.actionsOf(row.id))).toEqual([
      ['approve', 'reject'],
      ['freeze', 'review'],
      ['reactivate', 'substitute'],
    ]);
    expect(text()).not.toContain('El curso sigue en modo seguimiento');
  });

  it('names each source by reference and responsible, in its row and its confirmation', async () => {
    const page = await create();
    await answer({ economy: MANAGED_ADMIN });
    expect(page.rows()[0]).toMatchObject({ reference: '33333333', responsible: RESPONSIBLE });
    expect(text()).toContain('33333333');
    expect(text()).toContain('Ana Pérez');
    page.prepare(ACTIVE, 'freeze');
    fixture.detectChanges();
    const group = (fixture.nativeElement as HTMLElement).querySelector('[role="group"]');
    expect(group?.textContent).toContain('Pedido 44444444');
    expect(group?.textContent).toContain('Ana Pérez');
  });

  it('approves a pending source with the versions just read and reads everything again', async () => {
    const page = await create();
    await answer({ economy: MANAGED_ADMIN });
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
    await answer({ economy: MANAGED_ADMIN });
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
    await answer({ economy: MANAGED_ADMIN });
    page.prepare(ACTIVE, 'review');
    page.sourceEvidence.set('Revisión');
    page.confirmSource();
    backend()
      .expectOne(BASE + '/funding/backing')
      .flush({ code: 'credit_state_conflict' }, { status: 409, statusText: 'Conflict' });
    expect(page.failures().source).toBe('conflict');
    expect(page.pending()).toEqual({ id: ACTIVE, action: 'review' });
    // An answer, even a refusal, says what happened: nothing is held for a replay.
    expect(page.isHeld('source')).toBe(false);
    await rereads();
    fixture.detectChanges();
    expect(text()).toContain('El estado cambió mientras enviabas');
  });

  it('replays a command whose answer was lost with its body and key, not the new versions', async () => {
    const page = await create();
    await answer({ economy: MANAGED_ADMIN });
    page.limitAmount.set('100');
    page.limitEvidence.set('Resolución 9');
    page.saveLimit();
    const lost = backend().expectOne(BASE + '/funding/limits');
    const key = lost.request.headers.get('Idempotency-Key');
    lost.error(new ProgressEvent('error'), { status: 0, statusText: 'Unknown Error' });
    expect(page.isHeld('limit')).toBe(true);
    // The service did record it: the next read already carries the limit's next version.
    await rereads([{ ...COHORT_LIMIT, version: 3 }]);
    expect(text()).toContain('Reintentar el mismo envío');
    expect(text()).toContain('Al reintentar se reenvía exactamente lo mismo');
    page.saveLimit();
    const replay = backend().expectOne(BASE + '/funding/limits');
    expect(replay.request.headers.get('Idempotency-Key')).toBe(key);
    expect(replay.request.body).toMatchObject({ amount_usd: '100', version: 2 });
    replay.flush({ id: COHORT_LIMIT.id });
    expect(page.isHeld('limit')).toBe(false);
    expect(toast.success).toHaveBeenCalledWith('Límite registrado');
    await rereads();
  });

  it('starts a new operation only after the ADMIN discards the held one', async () => {
    const page = await create();
    await answer({ economy: MANAGED_ADMIN });
    page.limitAmount.set('100');
    page.limitEvidence.set('Resolución 9');
    page.saveLimit();
    const lost = backend().expectOne(BASE + '/funding/limits');
    const key = lost.request.headers.get('Idempotency-Key');
    lost.flush({ code: 'internal' }, { status: 503, statusText: 'Unavailable' });
    await rereads([{ ...COHORT_LIMIT, version: 3 }]);
    page.discardHeld('limit');
    expect(page.isHeld('limit')).toBe(false);
    expect(page.failures().limit).toBeUndefined();
    // The values stay: sending them now is a new operation on the version just read.
    page.saveLimit();
    const fresh = backend().expectOne(BASE + '/funding/limits');
    expect(fresh.request.headers.get('Idempotency-Key')).not.toBe(key);
    expect(fresh.request.body).toMatchObject({ amount_usd: '100', version: 3 });
    fresh.flush({ id: COHORT_LIMIT.id });
    await rereads();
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
      .expectOne(BASE + '/economy')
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

  it('does not send an institutional contribution while the course is in TRACKING', async () => {
    const page = await create();
    await answer();
    page.contributionAmount.set('10');
    page.contributionEvidence.set('Partida 2026');
    page.contribute();
    backend().expectNone(BASE + '/funding/admin-contribution');
    expect(page.contributionLocked()).toBe(true);
  });

  it('shows the current institutional total and asks before lowering it', async () => {
    const page = await create();
    await answer({ economy: MANAGED_ADMIN });
    expect(text()).toContain('Total institucional actual:');
    expect(page.institutionalText()).toContain(
      formatCreditDecimal('20000.000', page.i18n.locale()) + ' créditos',
    );
    expect(text()).toContain('Nuevo total institucional en USD');
    page.contributionAmount.set('0.1');
    page.contributionEvidence.set('Ajuste de partida');
    page.contribute();
    backend().expectNone(BASE + '/funding/admin-contribution');
    fixture.detectChanges();
    const usd = (value: string): string => formatUsd(value, page.i18n.locale());
    expect(text()).toContain(
      `Vas a bajar el total institucional de ${usd('0.2')} a ${usd('0.1')}: se va a retirar respaldo del curso`,
    );
    page.cancelReduction();
    expect(page.reductionPending()).toBe(false);
    page.contribute();
    backend().expectNone(BASE + '/funding/admin-contribution');
    page.confirmReduction();
    const req = backend().expectOne(BASE + '/funding/admin-contribution');
    expect(req.request.body).toEqual({
      amount_usd: '0.1',
      version: 3,
      evidence: 'Ajuste de partida',
    });
    req.flush({ id: 'c' });
    await rereads();
  });

  it('asks again when the amount changes after confirming a reduction', async () => {
    const page = await create();
    await answer({ economy: MANAGED_ADMIN });
    page.contributionAmount.set('0.1');
    page.contributionEvidence.set('Ajuste');
    page.contribute();
    page.confirmReduction();
    backend()
      .expectOne(BASE + '/funding/admin-contribution')
      .flush({ code: 'credit_state_conflict' }, { status: 409, statusText: 'Conflict' });
    await rereads();
    page.contributionAmount.set('0.05');
    page.contribute();
    backend().expectNone(BASE + '/funding/admin-contribution');
    expect(page.reductionPending()).toBe(true);
  });

  it('asks again with the new impact when another admin moved the version in between', async () => {
    const page = await create();
    await answer({ economy: MANAGED_ADMIN });
    page.contributionAmount.set('0.1');
    page.contributionEvidence.set('Ajuste');
    page.contribute();
    page.confirmReduction();
    backend()
      .expectOne(BASE + '/funding/admin-contribution')
      .flush({ code: 'credit_state_conflict' }, { status: 409, statusText: 'Conflict' });
    // Meanwhile another ADMIN raised the total to USD 150 (15.000.000 credits), on version 4.
    economy = {
      ...MANAGED_ADMIN,
      version: 4,
      finances: { ...MANAGED_ADMIN.finances, institutional: '15000000.000' },
    };
    await rereads();
    page.contribute();
    backend().expectNone(BASE + '/funding/admin-contribution');
    expect(page.reductionPending()).toBe(true);
    fixture.detectChanges();
    const usd = (value: string): string => formatUsd(value, page.i18n.locale());
    expect(text()).toContain(`de ${usd('150')} a ${usd('0.1')}`);
    page.confirmReduction();
    const req = backend().expectOne(BASE + '/funding/admin-contribution');
    expect(req.request.body).toMatchObject({ amount_usd: '0.1', version: 4 });
    req.flush({ id: 'c' });
    await rereads();
  });

  it('takes a zero institutional total, confirmed as the reduction it is', async () => {
    const page = await create();
    await answer({ economy: MANAGED_ADMIN });
    page.contributionAmount.set('0');
    page.contributionEvidence.set('Cierre de partida');
    expect(page.amountError('contribution', page.contributionAmount(), true)).toBe('');
    page.contribute();
    backend().expectNone(BASE + '/funding/admin-contribution');
    expect(page.reductionPending()).toBe(true);
    page.confirmReduction();
    const req = backend().expectOne(BASE + '/funding/admin-contribution');
    expect(req.request.body).toEqual({
      amount_usd: '0',
      version: 3,
      evidence: 'Cierre de partida',
    });
    req.flush({ id: 'c' });
    await rereads();
  });

  it('records an institutional contribution on the cohort version', async () => {
    const page = await create();
    await answer({ economy: MANAGED_ADMIN });
    page.contribute();
    expect(page.amountError('contribution', page.contributionAmount(), true)).toContain(
      'cero o un monto mayor',
    );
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
      .expectOne(BASE + '/economy')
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

  it('says activation is unavailable when the diagnosis fails', async () => {
    await create();
    backend()
      .expectOne(BASE + '/economy')
      .flush(TRACKING_ECONOMY);
    backend()
      .expectOne(BASE + '/economy/activation')
      .flush({ code: 'credit_store_unavailable' }, { status: 503, statusText: 'Unavailable' });
    backend()
      .expectOne(BASE + '/funding/sources')
      .flush([]);
    backend()
      .expectOne(BASE + '/funding/limits')
      .flush([]);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(text()).toContain('La activación no está disponible para este curso');
    expect(text()).not.toContain('Registrar checkpoint');
    expect(text()).toContain('El curso no tiene fuentes de respaldo');
  });

  it('offers the first checkpoint when the cohort has no economy yet, then reads the diagnosis', async () => {
    const page = await create();
    // Before its first checkpoint the service has no economy for the cohort: every read is a 404.
    const notFound = { status: 404, statusText: 'Not Found' };
    backend()
      .expectOne(BASE + '/economy')
      .flush({ code: 'credit_resource_not_found' }, notFound);
    backend()
      .expectOne(BASE + '/economy/activation')
      .flush({ code: 'credit_resource_not_found' }, notFound);
    backend()
      .expectOne(BASE + '/funding/sources')
      .flush([]);
    backend()
      .expectOne(BASE + '/funding/limits')
      .flush([]);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(page.missingCheckpoint()).toBe(true);
    expect(text()).toContain('El curso todavía no tiene economía de créditos V2');
    expect(text()).toContain('Registrar checkpoint');
    expect(text()).not.toContain('La activación no está disponible');
    // No economy yet is not a failure: no error state, and nothing but the checkpoint is offered.
    expect((fixture.nativeElement as HTMLElement).querySelector('app-error-state')).toBeNull();
    expect(text()).not.toContain('Límite de aportes del curso');
    // The checkpoint reference stays on purpose for the activation: it is not a draft.
    page.checkpointReference.set('cp-0');
    expect(page.dirty()).toBe(false);
    page.registerCheckpoint();
    const checkpoint = backend().expectOne(BASE + '/economy/checkpoint');
    expect(checkpoint.request.body).toEqual({ reference: 'cp-0' });
    checkpoint.flush({ reference: 'cp-0' });
    economy = TRACKING_ECONOMY;
    await rereads();
    expect(page.missingCheckpoint()).toBe(false);
    expect(page.checks().every(check => check.ok)).toBe(true);
  });

  it('keeps a held command after leaving the panel and replays it on coming back', async () => {
    const page = await create();
    await answer({ economy: MANAGED_ADMIN });
    page.limitAmount.set('100');
    page.limitEvidence.set('Resolución 9');
    page.saveLimit();
    const lost = backend().expectOne(BASE + '/funding/limits');
    const key = lost.request.headers.get('Idempotency-Key');
    lost.error(new ProgressEvent('error'), { status: 0, statusText: 'Unknown Error' });
    await rereads([{ ...COHORT_LIMIT, version: 3 }]);

    // The ADMIN leaves the panel and opens the same cohort again.
    fixture.destroy();
    fixture = TestBed.createComponent(CourseCreditEconomyAdminComponent);
    fixture.componentRef.setInput('cohortId', FIXTURE_COHORT);
    fixture.detectChanges();
    const again = fixture.componentInstance;
    await answer({ economy: MANAGED_ADMIN, limits: [{ ...COHORT_LIMIT, version: 3 }] });
    expect(again.isHeld('limit')).toBe(true);
    expect(again.limitAmount()).toBe('100');
    expect(again.limitEvidence()).toBe('Resolución 9');
    expect(text()).toContain('Reintentar el mismo envío');
    again.saveLimit();
    const replay = backend().expectOne(BASE + '/funding/limits');
    expect(replay.request.headers.get('Idempotency-Key')).toBe(key);
    expect(replay.request.body).toMatchObject({ amount_usd: '100', version: 2 });
    replay.flush({ id: COHORT_LIMIT.id });
    expect(again.isHeld('limit')).toBe(false);
    expect(toast.success).toHaveBeenCalledWith('Límite registrado');
    await rereads();
  });

  it('says V2 is off instead of hiding the panel, and offers nothing', async () => {
    const page = await create();
    backend()
      .expectOne(BASE + '/economy')
      .flush({ code: 'ROUTE_NOT_FOUND' }, { status: 404, statusText: 'Not Found' });
    backend()
      .match(() => true)
      .forEach(req => req.flush({ code: 'ROUTE_NOT_FOUND' }, { status: 404, statusText: 'No' }));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(page.v2Disabled()).toBe(true);
    expect(text()).toContain('no está habilitada');
    expect(text()).not.toContain('Registrar checkpoint');
    expect(page.missingCheckpoint()).toBe(false);
  });

  it('tells a denied position read and keeps the activation it can still read', async () => {
    const page = await create();
    backend()
      .expectOne(BASE + '/economy')
      .flush({ code: 'credit_permission_denied' }, { status: 403, statusText: 'Forbidden' });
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
    expect(page.economyAccess()).toBe('forbidden');
    expect(text()).toContain('no te deja leer la posición');
    expect((fixture.nativeElement as HTMLElement).querySelector('app-error-state')).toBeNull();
    // Version and mode come from the diagnosis, so the panel still works.
    expect(page.cohortVersion()).toBe(READY_ACTIVATION.version);
    expect(text()).toContain('Activar modo gestionado');
  });

  it('does not offer the checkpoint when the activation routes are off', async () => {
    const page = await create();
    backend()
      .expectOne(BASE + '/economy')
      .flush({ code: 'credit_resource_not_found' }, { status: 404, statusText: 'Not Found' });
    backend()
      .expectOne(BASE + '/economy/activation')
      .flush({ code: 'ROUTE_NOT_FOUND' }, { status: 404, statusText: 'Not Found' });
    backend()
      .match(() => true)
      .forEach(req => req.flush([]));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(page.activationDisabled()).toBe(true);
    expect(page.checkpointOffered()).toBe(false);
    expect(text()).toContain('managed-activation-enabled');
    expect(text()).not.toContain('Registrar checkpoint');
    page.checkpointReference.set('cp-0');
    page.registerCheckpoint();
    backend().expectNone(BASE + '/economy/checkpoint');
  });

  it('names each funding capability Identity has not granted instead of offering its operation', async () => {
    const page = await create(true, [
      'approveCourseCreditFunding',
      'limitCourseCreditFunding',
      'contributeCourseCreditFunding',
    ]);
    await answer({ economy: MANAGED_ADMIN });
    // Approving is not offered; backing actions, which the session holds, are.
    expect(page.actionsOf(PENDING)).toEqual([]);
    expect(page.actionsOf(ACTIVE)).toEqual(['freeze', 'review']);
    expect(text()).toContain('llm.funding.approve');
    expect(text()).toContain('llm.funding-limits.write');
    expect(text()).toContain('llm.funding-admin.write');
    page.prepare(PENDING, 'approve');
    expect(page.pending()).toBeNull();
    page.limitAmount.set('10');
    page.limitEvidence.set('ref');
    page.saveLimit();
    backend().expectNone(req => req.method === 'POST');
  });

  it('does not read the sources without the funding read capability, and says why', async () => {
    const page = await create(true, ['readCourseCreditFunding']);
    backend()
      .expectOne(BASE + '/economy')
      .flush(TRACKING_ECONOMY);
    backend()
      .expectOne(BASE + '/economy/activation')
      .flush(READY_ACTIVATION);
    backend().expectNone(BASE + '/funding/sources');
    backend().expectNone(BASE + '/funding/limits');
    await fixture.whenStable();
    fixture.detectChanges();
    expect(page.canReadFunding()).toBe(false);
    expect(text()).toContain('llm.funding-origin.read');
    // The limit is written on the version just read: without a read the form waits.
    expect(page.limitReadable()).toBe(false);
  });

  it('knows the V1 total is locked only with an approved teacher contribution in MANAGED', async () => {
    const page = await create();
    await answer({ economy: MANAGED_ADMIN });
    // ACTIVE and FROZEN sources of the fixture are approved teacher contributions.
    expect(page.teacherFunded()).toBe(true);
    TestBed.resetTestingModule();
    const tracking = await create();
    await answer({ economy: TRACKING_ECONOMY });
    expect(tracking.teacherFunded()).toBe(false);
  });

  it('takes a limit typed with a decimal comma and sends it as the service writes it', async () => {
    const page = await create();
    await answer();
    page.limitAmount.set('12,5');
    page.limitEvidence.set('Resolución 9');
    expect(page.amountError('limit', page.limitAmount(), true)).toBe('');
    page.saveLimit();
    const update = backend().expectOne(BASE + '/funding/limits');
    expect(update.request.body).toMatchObject({ amount_usd: '12.5' });
    update.flush({ id: COHORT_LIMIT.id });
    await rereads();
  });

  it('counts typed values as a draft and tells the host after an accepted command', async () => {
    const page = await create();
    await answer();
    let changes = 0;
    page.changed.subscribe(() => changes++);
    expect(page.dirty()).toBe(false);
    page.limitAmount.set('100');
    page.limitEvidence.set('Resolución 9');
    expect(page.dirty()).toBe(true);
    page.saveLimit();
    backend()
      .expectOne(BASE + '/funding/limits')
      .flush({ id: COHORT_LIMIT.id });
    expect(changes).toBe(1);
    expect(page.dirty()).toBe(false);
    await rereads();
  });
});
