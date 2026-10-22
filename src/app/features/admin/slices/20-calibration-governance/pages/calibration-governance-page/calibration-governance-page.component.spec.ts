import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import { expect, vi } from 'vitest';

import { provideFakeI18n } from '../../../../../../core/i18n/i18n-testing';
import { ApiError } from '../../../../../../core/models/problem-details.model';
import { ToastService } from '../../../../../../core/services/toast.service';
import { AdminCourseCatalogService } from '../../../../data-access/admin-course-catalog.service';
import { CourseLookupService } from '../../../../data-access/course-lookup.service';
import { VerificationPolicy } from '../../data-access/calibration-governance.models';
import { CalibrationGovernanceService } from '../../data-access/calibration-governance.service';
import { CalibrationGovernancePageComponent } from './calibration-governance-page.component';

const COURSE = '11111111-2222-4333-8444-555555555555';
const OTHER = '22222222-2222-4333-8444-555555555555';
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
    policy: ReturnType<typeof vi.fn>;
    updatePolicy: ReturnType<typeof vi.fn>;
  };
  let toast: { success: ReturnType<typeof vi.fn> };
  let lookup: {
    names: ReturnType<typeof signal>;
    label: (id: string) => string;
    request: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    service = {
      auditEvents: vi.fn(() =>
        of({
          items: [
            {
              event_id: 'e1',
              course_id: COURSE,
              calibration_run_id: 'run-12345678',
              actor_role: 'TEACHER',
              action: 'DRAFT_CONSUMED',
              reason_code: 'RUN_QUEUED',
              occurred_at: '2026-10-18T10:00:00Z',
            },
            {
              event_id: 'e2',
              course_id: null,
              actor_role: 'ADMIN',
              action: 'LIMIT_POLICY_VERSION_CREATED',
              reason_code: 'Más skills para el cuatrimestre',
              occurred_at: '2026-10-18T11:00:00Z',
            },
            {
              event_id: 'e3',
              course_id: OTHER,
              actor_role: 'ROBOT',
              action: 'SOMETHING_NEW',
              reason_code: 'INTERNAL_CODE',
              occurred_at: '2026-10-18T12:00:00Z',
            },
          ],
          page: 0,
          size: 20,
          total_elements: 3,
        }),
      ),
      policy: vi.fn(() => of(POLICY)),
      updatePolicy: vi.fn(() => of({ ...POLICY, enabled: false })),
    };
    toast = { success: vi.fn() };
    const names = new Map([[COURSE, 'Programación IV']]);
    lookup = {
      names: signal(names),
      label: (id: string): string => names.get(id) ?? 'admin.courseCatalog.unnamed',
      request: vi.fn(),
    };
    TestBed.configureTestingModule({
      imports: [CalibrationGovernancePageComponent],
      providers: [
        provideFakeI18n(),
        { provide: CalibrationGovernanceService, useValue: service },
        { provide: ToastService, useValue: toast },
        {
          provide: AdminCourseCatalogService,
          useValue: {
            entries: signal([]),
            names: signal(new Map()),
            state: signal('ready'),
            ensureLoaded: vi.fn(),
          },
        },
      ],
    });
    TestBed.overrideComponent(CalibrationGovernancePageComponent, {
      set: { providers: [{ provide: CourseLookupService, useValue: lookup }] },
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
    page.auditAction.set('DRAFT_CONSUMED');
    page.searchAudit();

    expect(service.auditEvents).toHaveBeenCalledWith({
      reason: 'revisión semanal',
      action: 'DRAFT_CONSUMED',
      page: 0,
      size: 20,
    });
  });

  it('says every event in words, with the course by its name and never an id', () => {
    page.auditReason.set('revisión semanal');
    page.searchAudit();
    fixture.detectChanges();

    const [launched, limits, unknown] = page.auditRows();
    expect(launched).toEqual(
      expect.objectContaining({
        action: 'admin.calibrationGovernance.audit.actions.DRAFT_CONSUMED',
        course: 'Programación IV',
        actor: 'admin.calibrationGovernance.audit.roles.TEACHER',
        reason: 'admin.calibrationGovernance.audit.reasons.RUN_QUEUED',
      }),
    );
    expect(limits).toEqual(
      expect.objectContaining({
        course: 'admin.calibrationGovernance.audit.wholePlatform',
        reason: 'Más skills para el cuatrimestre',
      }),
    );
    expect(unknown).toEqual(
      expect.objectContaining({
        action: 'admin.calibrationGovernance.audit.actions.other',
        course: 'admin.courseCatalog.unnamed',
        actor: '—',
        reason: '—',
      }),
    );
    expect(Object.keys(launched)).not.toContain('run');
    expect(lookup.request).toHaveBeenLastCalledWith([COURSE, OTHER]);
  });

  it('offers every action of the trail in words, after "everything"', () => {
    const options = page.actionOptions();

    expect(options[0]).toEqual({
      value: '',
      label: 'admin.calibrationGovernance.audit.allActions',
    });
    expect(options.map(option => option.value)).toContain('LIMIT_POLICY_VERSION_CREATED');
    // Each action is shown by its text, never by the code llm-service records.
    expect(
      options
        .slice(1)
        .every(option => option.label.startsWith('admin.calibrationGovernance.audit.actions.')),
    ).toBe(true);
  });

  it('explains a failed audit query by its status', () => {
    service.auditEvents.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 403 })));
    page.auditReason.set('revisión semanal');

    page.searchAudit(2);

    expect(page.auditPage()).toBe(2);
    expect(page.auditError()).toBe('admin.calibrationGovernance.errors.forbidden');
    expect(page.auditLoading()).toBe(false);
  });

  it('loads the policy of the course picked and turns it off with a reason', () => {
    page.selectTab('policy');
    page.pickCourse(COURSE);
    expect(service.policy).toHaveBeenCalledWith(COURSE);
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

  it('offers the intervals in words and keeps an unusual one the course already has', () => {
    page.pickCourse(COURSE);
    expect(page.intervalOptions().find(option => option.value === '86400')?.label).toBe(
      'admin.calibrationGovernance.policy.every.daysOne',
    );

    page.policyInterval.set('5400');

    const values = page.intervalOptions().map(option => option.value);
    expect(values).toContain('5400');
    expect(values).toEqual([...values].sort((a, b) => Number(a) - Number(b)));
    expect(page.intervalLabel(5_400)).toBe('admin.calibrationGovernance.policy.every.minutes');
    expect(page.intervalLabel(259_200)).toBe('admin.calibrationGovernance.policy.every.days');
  });

  it('offers to create a policy for a course without one, without an error, and retries a lost save with the same key', () => {
    service.policy.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 404 })));
    service.updatePolicy.mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 503 })),
    );
    page.pickCourse(COURSE);
    expect(page.policyError()).toBeNull();
    expect(page.policy()).toBeNull();
    expect(page.policyEditable()).toBe(true);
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

    page.pickCourse(COURSE);

    expect(page.policyError()).toBeNull();
    expect(page.policyEditable()).toBe(true);
  });

  it('hides the form when another course is picked, so a save never goes to it', () => {
    page.pickCourse(COURSE);
    expect(page.policyEditable()).toBe(true);

    page.policyCourse.set(OTHER);
    page.savePolicy();

    expect(page.policyEditable()).toBe(false);
    expect(service.updatePolicy).not.toHaveBeenCalled();
  });

  it('does not offer to create a policy when it could not be read', () => {
    service.policy.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 503 })));

    page.pickCourse(COURSE);

    expect(page.policyError()).toBe('admin.calibrationGovernance.errors.unavailable');
    expect(page.policyEditable()).toBe(false);
  });

  it('reads the other pages of an audit search with the filters it was made with', () => {
    page.auditReason.set('revisión semanal');
    page.auditAction.set('DRAFT_CREATED');
    page.searchAudit();
    page.auditAction.set('DRAFT_ABANDONED');

    page.searchAudit(1);

    expect(service.auditEvents).toHaveBeenLastCalledWith({
      reason: 'revisión semanal',
      action: 'DRAFT_CREATED',
      page: 1,
      size: 20,
    });
  });

  it('does not ask for a policy until a course is picked', () => {
    page.pickCourse('');
    page.savePolicy();

    expect(service.policy).not.toHaveBeenCalled();
    expect(service.updatePolicy).not.toHaveBeenCalled();
  });

  it('has no drafts tab, ignores unknown tabs and formats a missing date as a dash', () => {
    page.selectTab('drafts');

    expect(page.activeTab()).toBe('audit');
    expect(page.date(null)).toBe('—');
    expect(page.tabs().map(tab => tab.id)).toEqual(['audit', 'policy', 'limits']);
  });

  it('opens the institutional limits tab', () => {
    page.selectTab('limits');

    expect(page.activeTab()).toBe('limits');
  });

  it('ignores the answer of a policy load that a newer one replaced', () => {
    const first = new Subject<VerificationPolicy>();
    service.policy.mockReturnValueOnce(first);
    page.pickCourse(COURSE);

    page.pickCourse(OTHER);
    first.next({ ...POLICY, interval_seconds: 120 });

    expect(page.policyEditable()).toBe(true);
    expect(page.policyInterval()).toBe('86400');
  });

  it('keeps the saved policy of its own course when another one was picked during a save', () => {
    const saving = new Subject<VerificationPolicy>();
    service.updatePolicy.mockReturnValueOnce(saving);
    page.pickCourse(COURSE);
    page.policyInterval.set('3600');
    page.savePolicy();

    page.policyCourse.set(OTHER);
    saving.next({ ...POLICY, interval_seconds: 3600 });

    expect(toast.success).toHaveBeenCalled();
    expect(page.policyEditable()).toBe(false);
    expect(page.policy()?.interval_seconds).toBe(3600);
  });

  it('does not offer to create a policy when a save is rejected with a 404', () => {
    page.pickCourse(COURSE);
    service.updatePolicy.mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 404 })),
    );

    page.savePolicy();

    expect(page.policyError()).toBe('admin.calibrationGovernance.errors.saveRejected');
  });

  it('refuses a reason longer than the service accepts', () => {
    page.auditReason.set('x'.repeat(501));

    page.searchAudit();

    expect(service.auditEvents).not.toHaveBeenCalled();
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
