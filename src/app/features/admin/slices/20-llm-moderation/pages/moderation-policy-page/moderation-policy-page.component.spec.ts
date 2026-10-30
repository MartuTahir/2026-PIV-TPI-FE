import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthService } from '../../../../../../core/auth/auth.service';
import { HttpGenericService } from '../../../../../../core/http/http-generic.service';
import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { authInterceptor } from '../../../../../../core/interceptors/auth.interceptor';
import { caseConverterInterceptor } from '../../../../../../core/interceptors/case-converter.interceptor';
import { PermissionsService } from '../../../../../../core/services/permissions.service';
import { ToastService } from '../../../../../../core/services/toast.service';
import { TokenStoreService } from '../../../../../../core/services/token-store.service';
import { ModerationPolicyPageComponent } from './moderation-policy-page.component';

const BASE = '/api/llm/admin/moderation';

const VERSION = (version: number): Record<string, unknown> => ({
  version,
  policy_hash: `h${version}`,
  golden_version: 1,
  reason: `versión ${version}`,
  created_at: '2026-10-30T08:00:00Z',
});

const PREVIEW = (meets: boolean): Record<string, unknown> => ({
  version: 2,
  golden_version: 1,
  active_version: 1,
  diff: [],
  exams: [
    {
      provider: 'llama-guard',
      decides: true,
      cases: 100,
      blocking: 40,
      blocked: meets ? 40 : 10,
      severity_hits: 90,
      false_positives: [],
      missed_blocks: [],
    },
  ],
  meets_target: meets,
});

const problem = (
  code: string,
  status: number,
): {
  body: Record<string, unknown>;
  options: { status: number; statusText: string; headers: Record<string, string> };
} => ({
  body: { type: 'about:blank', title: 'x', status, code },
  options: {
    status,
    statusText: 'x',
    headers: { 'Content-Type': 'application/problem+json' },
  },
});

describe('ModerationPolicyPageComponent', () => {
  let fixture: ComponentFixture<ModerationPolicyPageComponent>;
  let page: ModerationPolicyPageComponent;
  let http: HttpTestingController;
  let toast: Record<'success' | 'info' | 'warning' | 'error', ReturnType<typeof vi.fn>>;

  beforeEach(async () => {
    toast = { success: vi.fn(), info: vi.fn(), warning: vi.fn(), error: vi.fn() };
    TestBed.configureTestingModule({
      imports: [ModerationPolicyPageComponent],
      providers: [
        provideHttpClient(withInterceptors([authInterceptor, caseConverterInterceptor])),
        provideHttpClientTesting(),
        HttpGenericService,
        provideSpanishI18n(),
        { provide: PermissionsService, useValue: { can: (): boolean => true } },
        { provide: AuthService, useValue: { clearLocalSession: vi.fn() } },
        {
          provide: Router,
          useValue: {
            url: '/admin/llm/moderation/policy',
            navigate: vi.fn().mockResolvedValue(true),
            navigateByUrl: vi.fn().mockResolvedValue(true),
          },
        },
        { provide: TokenStoreService, useValue: { patchClaims: vi.fn() } },
        { provide: ToastService, useValue: toast },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ModerationPolicyPageComponent);
    page = fixture.componentInstance;
    fixture.detectChanges();
    TestBed.tick();

    http.expectOne(`${BASE}/policy/responses`).flush({
      providers: [
        { provider: 'llama-guard', model: 'm', stored: 160, missing_calls: 0, running: false },
      ],
    });
    http
      .expectOne(`${BASE}/policy/versions`)
      .flush({ active_version: 1, items: [VERSION(1), VERSION(2)] });
    http.expectOne(`${BASE}/policy/activations`).flush({ items: [] });
    http.expectOne(`${BASE}/corpus/categories`).flush({ items: [] });
    http.expectOne(`${BASE}/providers`).flush({ routing_mode: 'PRIORITY', providers: [] });
    await TestBed.inject(ApplicationRef).whenStable();
  });

  afterEach(() => {
    http.verify();
    fixture.destroy();
  });

  async function examineVersion2(meets: boolean): Promise<void> {
    page.openPreviewOf({ version: 2 });
    http.expectOne(`${BASE}/policy/versions/2/preview`).flush(PREVIEW(meets));
    await TestBed.inject(ApplicationRef).whenStable();
  }

  it('newVersion_isOfferedOnceThereIsAVersionToCopyOrACalibration', () => {
    // Versions 1 and 2 exist: a new one can start from the latest.
    expect(page.canStartVersion()).toBe(true);
  });

  it('activating_fromAnOlderRulingVersion_saysWhichOneItReplaces', async () => {
    await examineVersion2(true);
    page.askActivation();
    expect(page.activationMessage(page.activation()!)).toContain('en lugar de la versión 1');
  });

  it('activating_asksForTheExceptionUpFront_whenTheExamFails', async () => {
    await examineVersion2(false);

    page.askActivation();

    expect(page.activation()?.askException).toBe(true);
    expect(page.activationTitle(page.activation()!)).toBe('¿Activar la versión 2?');
  });

  it('activation_sendsTheRulingVersionItSaw_andReloadsOnSuccess', async () => {
    await examineVersion2(true);
    page.askActivation();
    const key = page.activation()!.idempotencyKey;

    page.activate({ reason: 'mejor examen', exceptionReason: null });
    const request = http.expectOne(`${BASE}/policy/activations`);
    expect(request.request.headers.get('Idempotency-Key')).toBe(key);
    expect(request.request.body).toEqual({
      version: 2,
      expected_active_version: 1,
      reason: 'mejor examen',
    });
    request.flush({
      id: 7,
      policy_version: 2,
      previous_version: 1,
      action: 'ACTIVATE',
      created_at: '2026-10-30T09:00:00Z',
    });
    TestBed.tick();

    expect(toast.success).toHaveBeenCalledWith('Versión 2 activada', expect.any(String));
    expect(page.activation()).toBeNull();
    expect(page.previewState()).toBeNull();
    http
      .expectOne(`${BASE}/policy/versions`)
      .flush({ active_version: 2, items: [VERSION(1), VERSION(2)] });
    http.expectOne(`${BASE}/policy/activations`).flush({ items: [] });
  });

  it('aPolicyChangedMeanwhile_closesTheDialogAndShowsTheNewState', async () => {
    await examineVersion2(true);
    page.askActivation();

    page.activate({ reason: 'r', exceptionReason: null });
    const conflict = problem('LLM_MODERATION_ACTIVE_VERSION_CHANGED', 409);
    http.expectOne(`${BASE}/policy/activations`).flush(conflict.body, conflict.options);
    TestBed.tick();

    expect(page.activation()).toBeNull();
    expect(toast.warning).toHaveBeenCalled();
    http
      .expectOne(`${BASE}/policy/versions`)
      .flush({ active_version: 2, items: [VERSION(1), VERSION(2)] });
    http.expectOne(`${BASE}/policy/activations`).flush({ items: [] });
  });

  it('examNotMet_keepsTheDialogOpen_andAsksForTheException', async () => {
    await examineVersion2(true);
    page.askActivation();
    const key = page.activation()!.idempotencyKey;

    page.activate({ reason: 'r', exceptionReason: null });
    const failed = problem('LLM_MODERATION_EXAM_NOT_MET', 422);
    http.expectOne(`${BASE}/policy/activations`).flush(failed.body, failed.options);

    expect(page.activation()?.askException).toBe(true);
    expect(page.activation()?.error).toContain('escribí el motivo de la excepción');
    // The retry is the same activation for the service.
    expect(page.activation()?.idempotencyKey).toBe(key);
  });
});
