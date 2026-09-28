import { HttpErrorResponse } from '@angular/common/http';

import { describeAuditError } from './audit-error';

function backendError(status: number, message: string): HttpErrorResponse {
  return new HttpErrorResponse({
    status,
    error: { timestamp: '2026-09-27T20:00:00Z', status, error: 'Error', message },
  });
}

describe('describeAuditError', () => {
  it('describeAuditError_400_asksToReviewFiltersWithBackendDetail', () => {
    // GIVEN
    const error = backendError(400, 'limit must be between 1 and 100');

    // WHEN
    const view = describeAuditError(error);

    // THEN
    expect(view).toEqual({
      message: 'Revisá los filtros de la búsqueda.',
      detail: 'limit must be between 1 and 100',
      retryable: false,
    });
  });

  it('describeAuditError_401_reportsInvalidSessionWithoutRetry', () => {
    // GIVEN
    const error = backendError(401, 'Missing or invalid credentials');

    // WHEN
    const view = describeAuditError(error);

    // THEN
    expect(view.message).toBe('Tu sesión no es válida. Volvé a iniciar sesión.');
    expect(view.retryable).toBe(false);
  });

  it('describeAuditError_403_reportsMissingPermissionWithoutRetry', () => {
    // GIVEN
    const error = backendError(403, 'Access denied: insufficient permissions');

    // WHEN
    const view = describeAuditError(error);

    // THEN
    expect(view).toEqual({
      message: 'No tenés permisos para ver la auditoría administrativa.',
      detail: null,
      retryable: false,
    });
  });

  it('describeAuditError_502_explainsIdentityServiceFailureWithDetailAndRetry', () => {
    // GIVEN
    const error = backendError(502, 'The identity service does not expose the audit history');

    // WHEN
    const view = describeAuditError(error);

    // THEN
    expect(view).toEqual({
      message: 'El servicio de identidad no pudo devolver el historial de auditoría.',
      detail: 'The identity service does not expose the audit history',
      retryable: true,
    });
  });

  it('describeAuditError_503_reportsUnavailableIdentityServiceWithRetry', () => {
    // GIVEN
    const error = backendError(503, 'The identity service is not available');

    // WHEN
    const view = describeAuditError(error);

    // THEN
    expect(view.message).toBe(
      'El servicio de identidad no está disponible. Reintentá en unos minutos.',
    );
    expect(view.retryable).toBe(true);
  });

  it('describeAuditError_networkFailure_treatsItAsUnavailable', () => {
    // GIVEN
    const error = new HttpErrorResponse({ status: 0, statusText: 'Unknown Error' });

    // WHEN
    const view = describeAuditError(error);

    // THEN
    expect(view.retryable).toBe(true);
    expect(view.message).toContain('no está disponible');
  });

  it('describeAuditError_unexpectedStatus_showsGenericMessageWithDetail', () => {
    // GIVEN
    const error = backendError(500, 'An internal server error occurred');

    // WHEN
    const view = describeAuditError(error);

    // THEN
    expect(view).toEqual({
      message: 'No se pudo cargar la auditoría administrativa.',
      detail: 'An internal server error occurred',
      retryable: true,
    });
  });
});
