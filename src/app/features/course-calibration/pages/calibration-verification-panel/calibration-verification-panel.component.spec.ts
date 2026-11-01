import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { describe, expect, it, Mock, vi } from 'vitest';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import {
  FakeResource,
  fakeResource,
} from '../../../admin/slices/09-llm-providers/data-access/fake-resource.testing';
import { llmProblem } from '../../data-access/calibration-error.testing';
import { CourseCalibrationVerificationService } from '../../data-access/calibration-verification-api';
import { CalibrationVerification } from '../../data-access/calibration-verification.models';
import { CalibrationVerificationPanelComponent } from './calibration-verification-panel.component';

const verification = (state: CalibrationVerification['state']): CalibrationVerification => ({
  verification_id: 'v1',
  course_cohort_id: 'c1',
  activation_id: 'run-1',
  origin: 'MANUAL',
  state,
  requested_at: '2026-10-20T10:00:00Z',
});

describe('CalibrationVerificationPanelComponent', () => {
  let fixture: ComponentFixture<CalibrationVerificationPanelComponent>;
  let panel: CalibrationVerificationPanelComponent;
  let detail: FakeResource<CalibrationVerification | undefined>;
  let service: { trigger: Mock; verificationResource: Mock };

  function render(canWrite = true): HTMLElement {
    detail = fakeResource<CalibrationVerification | undefined>(undefined);
    service = {
      trigger: vi.fn(() => of(verification('QUEUED'))),
      verificationResource: vi.fn(() => detail),
    };
    TestBed.configureTestingModule({
      imports: [CalibrationVerificationPanelComponent],
      providers: [
        provideFakeI18n(),
        { provide: CourseCalibrationVerificationService, useValue: service },
      ],
    });
    fixture = TestBed.createComponent(CalibrationVerificationPanelComponent);
    panel = fixture.componentInstance;
    fixture.componentRef.setInput('courseId', 'c1');
    fixture.componentRef.setInput('canWrite', canWrite);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('explains the check and offers it only to a teacher who can write', () => {
    const host = render();
    expect(host.textContent).toContain('courses.calibration.verification.intro');
    expect(host.textContent).toContain('courses.calibration.verification.verifyNow');

    TestBed.resetTestingModule();
    const readOnly = render(false);
    expect(readOnly.textContent).not.toContain('courses.calibration.verification.verifyNow');
  });

  it('starts a verification with the reason and follows it', () => {
    render();
    panel.openDrawer();

    panel.verify('Chequeo semanal');

    expect(service.trigger).toHaveBeenCalledWith('c1', 'Chequeo semanal', expect.any(String));
    expect(panel.verificationId()).toBe('v1');
    expect(panel.drawerOpen()).toBe(false);
    expect(panel.current()?.state).toBe('QUEUED');
    expect(panel.outcomeKey(verification('QUEUED'))).toBe(
      'courses.calibration.verification.outcome.running',
    );
  });

  it('shows the finished result from the detail, in words and not color alone', () => {
    render();
    panel.verify('Chequeo');
    detail.value.set(verification('FAILED_TOLERANCE'));

    expect(panel.stateText(panel.current()!)).toBe(
      'courses.calibration.verification.state.FAILED_TOLERANCE',
    );
    expect(panel.tone(panel.current()!)).toBe('danger');
    expect(panel.outcomeKey(panel.current()!)).toBe(
      'courses.calibration.verification.outcome.tolerance',
    );
    expect(panel.tone(verification('PASSED'))).toBe('success');
  });

  describe('when the detail cannot be read', () => {
    const FAILED_KEY = 'courses.calibration.verification.errors.statusUnavailable';

    function retryButton(host: HTMLElement): HTMLButtonElement | undefined {
      return Array.from(host.querySelectorAll('button')).find(button =>
        button.textContent?.includes('common.actions.retry'),
      );
    }

    it.each([403, 404, 500])(
      'warns, keeps the last known state and offers to read it again (%s)',
      status => {
        const host = render();
        panel.verify('Chequeo');
        detail.error.set(new HttpErrorResponse({ status }));
        fixture.detectChanges();

        expect(host.querySelector('[role="alert"]')).not.toBeNull();
        expect(host.textContent).toContain(FAILED_KEY);
        expect(host.textContent).toContain('courses.calibration.verification.state.QUEUED');

        retryButton(host)?.click();

        expect(detail.reload).toHaveBeenCalledOnce();
      },
    );

    it('shows no warning while the detail reads fine', () => {
      const host = render();
      panel.verify('Chequeo');
      fixture.detectChanges();

      expect(host.textContent).not.toContain(FAILED_KEY);
      expect(retryButton(host)).toBeUndefined();
    });

    it('shows no warning before a verification was started', () => {
      const host = render();
      detail.error.set(new HttpErrorResponse({ status: 500 }));
      fixture.detectChanges();

      expect(host.textContent).not.toContain(FAILED_KEY);
    });

    it('drops the warning once the verification is finished', () => {
      const host = render();
      panel.verify('Chequeo');
      detail.value.set(verification('PASSED'));
      detail.error.set(new HttpErrorResponse({ status: 500 }));
      fixture.detectChanges();

      expect(host.textContent).not.toContain(FAILED_KEY);
    });
  });

  it('explains an open verification and keeps the panel open to retry', () => {
    render();
    service.trigger.mockReturnValue(
      throwError(() => llmProblem(409, { code: 'VERIFICATION_ALREADY_OPEN' })),
    );
    panel.openDrawer();

    panel.verify('Chequeo');

    expect(panel.error()).toBe('courses.calibration.verification.errors.VERIFICATION_ALREADY_OPEN');
    expect(panel.drawerOpen()).toBe(true);
    expect(panel.verificationId()).toBeNull();
  });

  it('a 403 and an unknown failure get their own text', () => {
    render();
    service.trigger.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 403 })));
    panel.verify('Chequeo');
    expect(panel.error()).toBe('courses.calibration.verification.errors.forbidden');

    service.trigger.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 500 })));
    panel.verify('Otro chequeo');
    expect(panel.error()).toBe('courses.calibration.verification.errors.generic');
  });
});
