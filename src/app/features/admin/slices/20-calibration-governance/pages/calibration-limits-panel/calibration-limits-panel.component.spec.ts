import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { describe, expect, it, Mock, vi } from 'vitest';

import { provideFakeI18n } from '../../../../../../core/i18n/i18n-testing';
import { CalibrationGovernanceService } from '../../data-access/calibration-governance.service';
import { ApiError } from '../../../../../../core/models/problem-details.model';
import { CalibrationLimitsPanelComponent } from './calibration-limits-panel.component';

describe('CalibrationLimitsPanelComponent', () => {
  let fixture: ComponentFixture<CalibrationLimitsPanelComponent>;
  let panel: CalibrationLimitsPanelComponent;
  let service: { updateLimits: Mock };

  function render(): void {
    service = {
      updateLimits: vi.fn(() =>
        of({
          policy_id: 'p2',
          effective_from: '2026-10-20T10:00:00Z',
          max_skill_count: 5,
          max_skill_bytes: 65536,
          max_context_tokens: 32000,
          max_requests_per_window: 10,
          window_seconds: 3600,
        }),
      ),
    };
    TestBed.configureTestingModule({
      imports: [CalibrationLimitsPanelComponent],
      providers: [provideFakeI18n(), { provide: CalibrationGovernanceService, useValue: service }],
    });
    fixture = TestBed.createComponent(CalibrationLimitsPanelComponent);
    panel = fixture.componentInstance;
    fixture.detectChanges();
  }

  function fill(values: Partial<Record<string, string>>): void {
    const all = {
      maxSkillCount: '5',
      maxSkillKilobytes: '64',
      maxContextTokens: '32000',
      maxRequestsPerWindow: '10',
      windowMinutes: '60',
      reason: 'Ajuste del cuatrimestre',
      ...values,
    };
    for (const [field, value] of Object.entries(all)) {
      panel.limitsForm[field as keyof typeof all]().value.set(value);
    }
  }

  const submit = (): void => panel.submit(new Event('submit'));

  it('saves the limits in bytes and seconds with the reason', () => {
    render();
    fill({});

    submit();

    const [reason, update] = service.updateLimits.mock.calls[0] as [
      string,
      { limits: Record<string, number>; effective_from: string },
    ];
    expect(reason).toBe('Ajuste del cuatrimestre');
    expect(update.limits).toEqual({
      max_skill_count: 5,
      max_skill_bytes: 65536,
      max_context_tokens: 32000,
      max_requests_per_window: 10,
      window_seconds: 3600,
    });
    expect(typeof update.effective_from).toBe('string');
    expect(panel.savedLines()).toBe('admin.calibrationGovernance.limits.saved');
  });

  it('does not save a number that is not whole, a zero window or a short reason', () => {
    render();
    fill({ maxSkillCount: '2.5', windowMinutes: '0', reason: 'corto' });

    submit();

    expect(service.updateLimits).not.toHaveBeenCalled();
    expect(panel.fieldError('maxSkillCount')).toBe(
      'admin.calibrationGovernance.limits.errors.number',
    );
    expect(panel.fieldError('windowMinutes')).toBe(
      'admin.calibrationGovernance.limits.errors.window',
    );
    expect(panel.fieldError('reason')).toBe('admin.calibrationGovernance.limits.errors.reason');
  });

  it('shows errors only after the first try', () => {
    render();

    expect(panel.fieldError('maxSkillCount')).toBe('');
  });

  it('says the limits could not be saved when the service fails', () => {
    render();
    service.updateLimits.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 503 })));
    fill({});

    submit();

    expect(panel.error()).toBe('admin.calibrationGovernance.limits.errors.save');
    expect(panel.busy()).toBe(false);
  });

  it('says to check entered values when validation fails (422)', () => {
    render();
    service.updateLimits.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 422 })));
    fill({});

    submit();

    expect(panel.error()).toBe('admin.calibrationGovernance.limits.errors.validation');
    expect(panel.busy()).toBe(false);
  });

  it('says to check entered values when validation fails with an ApiError (422)', () => {
    render();
    const apiError = new ApiError(
      {
        type: 'about:blank',
        title: 'Validation',
        status: 422,
        detail: 'invalid',
        instance: '',
        requestId: '',
      },
      'validation',
    );
    service.updateLimits.mockReturnValue(throwError(() => apiError));
    fill({});

    submit();

    expect(panel.error()).toBe('admin.calibrationGovernance.limits.errors.validation');
    expect(panel.busy()).toBe(false);
  });

  it('reports network failure when status is 0', () => {
    render();
    service.updateLimits.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 0 })));
    fill({});

    submit();

    expect(panel.error()).toBe('admin.calibrationGovernance.limits.errors.network');
    expect(panel.busy()).toBe(false);
  });
});
