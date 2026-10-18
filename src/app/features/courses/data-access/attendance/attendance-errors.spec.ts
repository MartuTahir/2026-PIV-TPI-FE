import { HttpErrorResponse } from '@angular/common/http';

import { ApiError, ProblemDetails } from '../../../../core/models/problem-details.model';
import { attendanceErrorCode, attendanceErrorMessage } from './attendance-errors';

describe('attendance errors', () => {
  const i18n = {
    t: (key: string) => key,
    has: (key: string) => key === 'courses.attendance.errors.TOKEN_EXPIRED',
  } as unknown as Parameters<typeof attendanceErrorMessage>[1];

  function apiError(status: number, code?: string): ApiError {
    const problem = {
      type: 'https://api.utn.edu.ar/problems/conflict',
      title: 'Conflict',
      status,
      detail: 'Rejected',
      instance: '/attendance',
      requestId: 'req-1',
      ...(code ? { code } : {}),
    } as ProblemDetails;
    return new ApiError(problem, null);
  }

  it('reads the code from a raw HTTP error', () => {
    const error = new HttpErrorResponse({ status: 409, error: { code: 'TOKEN_EXPIRED' } });

    expect(attendanceErrorCode(error)).toBe('TOKEN_EXPIRED');
  });

  it('reads the code from an ApiError built by the interceptor', () => {
    expect(attendanceErrorCode(apiError(409, 'TOKEN_EXPIRED'))).toBe('TOKEN_EXPIRED');
  });

  it('returns an empty code for anything else', () => {
    expect(attendanceErrorCode(apiError(409))).toBe('');
    expect(attendanceErrorCode(new Error('boom'))).toBe('');
  });

  it('picks the specific message for an ApiError code', () => {
    expect(attendanceErrorMessage(apiError(409, 'TOKEN_EXPIRED'), i18n)).toBe(
      'courses.attendance.errors.TOKEN_EXPIRED',
    );
  });

  it('falls back to the status of an ApiError', () => {
    expect(attendanceErrorMessage(apiError(403), i18n)).toBe('courses.attendance.errors.forbidden');
    expect(attendanceErrorMessage(apiError(409, 'OTHER'), i18n)).toBe(
      'courses.attendance.errors.conflict',
    );
    expect(attendanceErrorMessage(apiError(500), i18n)).toBe('courses.attendance.errors.generic');
  });
});
