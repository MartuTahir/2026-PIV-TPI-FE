import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import { expect, vi } from 'vitest';

import { provideFakeI18n } from '../../../../../../core/i18n/i18n-testing';
import { ApiError } from '../../../../../../core/models/problem-details.model';
import { ToastService } from '../../../../../../core/services/toast.service';
import { VerificationPolicy } from '../../data-access/calibration-governance.models';
import { CalibrationGovernanceService } from '../../data-access/calibration-governance.service';
import { CalibrationGovernancePageComponent } from './calibration-governance-page.component';

const COURSE = '11111111-2222-4333-8444-555555555555';
const POLICY: VerificationPolicy = {
  policy_id: 'p1',
  course_cohort_id: COURSE,
  enabled: true,
  interval_seconds: 86_400,
  next_due_at: '2026-10-19T10:00:00Z',
  updated_at: '2026-10-18T10:00:00Z',
};

describe('CalibrationGovernancePageComponent', () => {
  let fixture: ComponentFixture<CalibrationGovernancePageComponent>;
  let page: CalibrationGovernancePageComponent;
  let service: {
    auditEvents: ReturnType<typeof vi.fn>;
    drafts: ReturnType<typeof vi.fn>;
    policy: ReturnType<typeof vi.fn>;
    updatePolicy: ReturnType<typeof vi.fn>;
  };
  let toast: { success: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    service = {
      auditEvents: vi.fn(() =>
        of({
          items: [
            {
              event_id: 'e1',
              course_id: COURSE,
              calibration_run_id: 'run-12345678',
              actor_role: 'PROFESSOR',
              action: 'golden_set.import_committed',
              occurred_at: '2026-10-18T10:00:00Z',
            },
          ],
          page: 0,
          size: 20,
          total_elements: 1,
        }),
      ),
      drafts: vi.fn(() =>
        of({
          items: [
            {
              draft_id: 'draft-1234567',
              course_id: COURSE,
              challenge_id: 'challenge-99',
              target_type: 'CHALLENGE',
              revision: 2,
              state: 'DRAFT',
              created_at: '2026-10-18T10:00:00Z',
              updated_at: '2026-10-18T11:00:00Z',
            },
          ],
          page: 0,
          size: 20,
          total_elements: 1,
        }),
      ),
      policy: vi.fn(() => of(POLICY)),
      updatePolicy: vi.fn(() => of({ ...POLICY, enabled: false })),
    };
    toast = { success: vi.fn() };
    TestBed.configureTestingModule({
      imports: [CalibrationGovernancePageComponent],
      providers: [
        provideFakeI18n(),
        { provide: CalibrationGovernanceService, useValue: service },
        { provide: ToastService, useValue: toast },
      ],
    });
    fixture = TestBed.createComponent(CalibrationGovernancePageComponent);
    page = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('asks for a reason before reading the audit trail', () => {
    page.auditReason.set('corto');
    page.searchAudit();
    expect(service.auditEvents).not.toHaveBeenCalled();

    page.auditReason.set('  revisión semanal  ');
    page.auditAction.set(' golden_set.import_committed ');
    page.searchAudit();

    expect(service.auditEvents).toHaveBeenCalledWith({
      reason: 'revisión semanal',
      action: 'golden_set.import_committed',
      page: 0,
      size: 20,
    });
    expect(page.auditRows()[0]['run']).toBe('run-1234');
  });

  it('explains a failed audit query by its status', () => {
    service.auditEvents.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 403 })));
    page.auditReason.set('revisión semanal');

    page.searchAudit(2);

    expect(page.auditPage()).toBe(2);
    expect(page.auditError()).toBe('admin.calibrationGovernance.errors.forbidden');
    expect(page.auditLoading()).toBe(false);
  });

  it('lists the drafts with their scope', () => {
    page.selectTab('drafts');
    page.draftsReason.set('auditoría mensual');

    page.searchDrafts();

    expect(page.activeTab()).toBe('drafts');
    expect(page.draftRows()[0]['target']).toBe('CHALLENGE · challeng');
  });

  it('shows why the drafts could not be read', () => {
    service.drafts.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 0 })));
    page.draftsReason.set('auditoría mensual');

    page.searchDrafts();

    expect(page.draftsError()).toBe('admin.calibrationGovernance.errors.unavailable');
  });

  it('loads the policy of a course and turns it off with a reason', () => {
    page.selectTab('policy');
    page.policyCourse.set(COURSE);
    page.loadPolicy();
    expect(page.policyEnabled()).toBe(true);
    expect(page.policyInterval()).toBe('86400');

    page.policyEnabled.set(false);
    expect(page.policyFormProblem()).toBe(
      'admin.calibrationGovernance.policy.errors.reasonRequired',
    );
    page.policyReason.set('pausa por mantenimiento');
    page.savePolicy();

    expect(service.updatePolicy).toHaveBeenCalledWith(
      {
        course_cohort_id: COURSE,
        enabled: false,
        interval_seconds: 86_400,
        reason: 'pausa por mantenimiento',
      },
      expect.any(String),
    );
    expect(toast.success).toHaveBeenCalled();
    expect(page.policy()?.enabled).toBe(false);
  });

  it('lets a course without a policy create one, and retries a lost save with the same key', () => {
    service.policy.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 404 })));
    service.updatePolicy.mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 503 })),
    );
    page.policyCourse.set(COURSE);
    page.loadPolicy();
    expect(page.policyError()).toBe('admin.calibrationGovernance.errors.notFound');
    expect(page.policyInterval()).toBe('86400');

    page.policyEnabled.set(true);
    page.savePolicy();
    page.savePolicy();

    const [first, second] = service.updatePolicy.mock.calls.map(call => call[1] as string);
    expect(second).toBe(first);
  });

  it('reads the status of a problem the auth interceptor wrapped', () => {
    service.policy.mockReturnValue(
      throwError(
        () =>
          new ApiError(
            {
              type: 'about:blank',
              title: 'Not Found',
              status: 404,
              detail: 'x',
              instance: '/x',
              requestId: 'r1',
            },
            null,
          ),
      ),
    );
    page.policyCourse.set(COURSE);

    page.loadPolicy();

    expect(page.policyError()).toBe('admin.calibrationGovernance.errors.notFound');
  });

  it('hides the form when another course is typed, so a save never goes to it', () => {
    page.policyCourse.set(COURSE);
    page.loadPolicy();
    expect(page.policyEditable()).toBe(true);

    page.policyCourse.set('22222222-2222-4333-8444-555555555555');
    page.savePolicy();

    expect(page.policyEditable()).toBe(false);
    expect(service.updatePolicy).not.toHaveBeenCalled();
  });

  it('does not offer to create a policy when it could not be read', () => {
    service.policy.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 503 })));
    page.policyCourse.set(COURSE);

    page.loadPolicy();

    expect(page.policyError()).toBe('admin.calibrationGovernance.errors.unavailable');
    expect(page.policyEditable()).toBe(false);
  });

  it('reads the other pages of an audit search with the filters it was made with', () => {
    page.auditReason.set('revisión semanal');
    page.auditAction.set('calibration.run_started');
    page.searchAudit();
    page.auditAction.set('otra.accion');

    page.searchAudit(1);

    expect(service.auditEvents).toHaveBeenLastCalledWith({
      reason: 'revisión semanal',
      action: 'calibration.run_started',
      page: 1,
      size: 20,
    });
  });

  it('reads the other pages of a drafts search with its reason', () => {
    page.draftsReason.set('auditoría mensual');
    page.searchDrafts();
    page.draftsReason.set('otro motivo distinto');

    page.searchDrafts(1);

    expect(service.drafts).toHaveBeenLastCalledWith('auditoría mensual', 1, 20);
  });

  it('does not ask for a policy without a valid course id', () => {
    page.policyCourse.set('no-es-un-id');

    page.loadPolicy();
    page.savePolicy();

    expect(service.policy).not.toHaveBeenCalled();
    expect(service.updatePolicy).not.toHaveBeenCalled();
  });

  it('ignores unknown tabs and formats a missing date as a dash', () => {
    page.selectTab('other');

    expect(page.activeTab()).toBe('audit');
    expect(page.date(null)).toBe('—');
    expect(page.tabs().map(tab => tab.id)).toEqual(['audit', 'drafts', 'policy', 'limits']);
  });

  it('opens the institutional limits tab', () => {
    page.selectTab('limits');

    expect(page.activeTab()).toBe('limits');
  });

  it('ignores the answer of a policy load that a newer one replaced', () => {
    const first = new Subject<VerificationPolicy>();
    service.policy.mockReturnValueOnce(first);
    page.policyCourse.set(COURSE);
    page.loadPolicy();

    const other = '22222222-2222-4333-8444-555555555555';
    page.policyCourse.set(other);
    page.loadPolicy();
    first.next({ ...POLICY, interval_seconds: 120 });

    expect(page.policyEditable()).toBe(true);
    expect(page.policyInterval()).toBe('86400');
  });

  it('keeps the saved policy of its own course when another one was typed during a save', () => {
    const saving = new Subject<VerificationPolicy>();
    service.updatePolicy.mockReturnValueOnce(saving);
    page.policyCourse.set(COURSE);
    page.loadPolicy();
    page.policyInterval.set('3600');
    page.savePolicy();

    page.policyCourse.set('22222222-2222-4333-8444-555555555555');
    saving.next({ ...POLICY, interval_seconds: 3600 });

    expect(toast.success).toHaveBeenCalled();
    expect(page.policyEditable()).toBe(false);
    expect(page.policy()?.interval_seconds).toBe(3600);
  });

  it('does not offer to create a policy when a save is rejected with a 404', () => {
    page.policyCourse.set(COURSE);
    page.loadPolicy();
    service.updatePolicy.mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 404 })),
    );

    page.savePolicy();

    expect(page.policyError()).toBe('admin.calibrationGovernance.errors.saveRejected');
  });

  it('refuses a reason longer than the service accepts', () => {
    page.auditReason.set('x'.repeat(501));
    page.draftsReason.set('x'.repeat(501));

    page.searchAudit();
    page.searchDrafts();

    expect(service.auditEvents).not.toHaveBeenCalled();
    expect(service.drafts).not.toHaveBeenCalled();
  });

  it('drops the rows of the previous search when a new one fails', () => {
    page.auditReason.set('revisión semanal');
    page.searchAudit();
    expect(page.audit()).not.toBeNull();

    service.auditEvents.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 503 })));
    page.searchAudit();

    expect(page.audit()).toBeNull();
    expect(page.auditError()).toBe('admin.calibrationGovernance.errors.unavailable');
  });
});
