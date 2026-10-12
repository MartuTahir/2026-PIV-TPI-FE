import { HttpErrorResponse } from '@angular/common/http';

import { spanishI18n } from '../../../core/i18n/i18n-testing';
import { archiveErrorKey, endsAfter, toLocalIsoDate } from './cohort-archive.models';

const i18n = spanishI18n();

/** Spanish copy of the archive error, as the page shows it. */
function archiveErrorMessage(error: HttpErrorResponse): string {
  return i18n.t(archiveErrorKey(error));
}

function failure(status: number, error: unknown = null): HttpErrorResponse {
  return new HttpErrorResponse({ status, error });
}

describe('cohort archive models', () => {
  const conflicts: readonly (readonly [string, string])[] = [
    ['COHORT_NOT_ACTIVE', 'Solo se puede archivar una cohorte que esté activa.'],
    ['PENDING_ENROLLMENTS', 'Hay solicitudes de matrícula pendientes'],
    ['MISSING_FINAL_ACADEMIC_STATUS', 'Hay alumnos sin situación académica final'],
    ['PENDING_BLOCKING_QUIZZES', 'no entregaron un cuestionario marcado como bloqueante'],
    ['OPEN_CHALLENGE_ATTEMPTS', 'intentos abiertos o sin calificar en el Motor de Desafíos'],
  ];

  for (const [code, expected] of conflicts) {
    it(`explains the ${code} rejection`, () => {
      const message = archiveErrorMessage(
        failure(409, { status: 409, code, message: 'backend detail' }),
      );

      expect(message).toContain(expected);
    });
  }

  it('falls back to a generic message for an unknown 409 code', () => {
    expect(archiveErrorMessage(failure(409, { code: 'SOMETHING_ELSE' }))).toBe(
      'La cohorte todavía no cumple los requisitos para archivarse.',
    );
    expect(archiveErrorMessage(failure(409))).toBe(
      'La cohorte todavía no cumple los requisitos para archivarse.',
    );
  });

  it('explains permission, missing cohort and Motor outages', () => {
    expect(archiveErrorMessage(failure(403, { code: 'FORBIDDEN' }))).toBe(
      'No tenés permiso para archivar esta cohorte.',
    );
    expect(archiveErrorMessage(failure(404))).toBe('La cohorte no existe o fue dada de baja.');
    expect(archiveErrorMessage(failure(503, { code: 'SERVICE_UNAVAILABLE' }))).toContain(
      'El Motor de Desafíos no está disponible',
    );
    expect(archiveErrorMessage(failure(0))).toBe(
      'No se pudo archivar la cohorte. Intentá nuevamente en unos minutos.',
    );
  });

  it('formats dates in local time as YYYY-MM-DD', () => {
    expect(toLocalIsoDate(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(toLocalIsoDate(new Date(2026, 11, 31, 23, 59))).toBe('2026-12-31');
  });

  it('considers the course running until its end date, inclusive', () => {
    expect(endsAfter('2026-07-31', '2026-07-30')).toBe(true);
    expect(endsAfter('2026-07-31', '2026-07-31')).toBe(true);
    expect(endsAfter('2026-07-31', '2026-08-01')).toBe(false);
    expect(endsAfter(undefined, '2026-08-01')).toBe(false);
  });
});
