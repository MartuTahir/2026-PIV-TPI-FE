import { HttpErrorResponse } from '@angular/common/http';

import { ApiError } from '../../../../core/models/problem-details.model';
import { catalogErrorMessage } from './catalog-page.component';

describe('catalogErrorMessage', () => {
  it('explains when the student is not enrolled', () => {
    const error = new ApiError(
      {
        type: 'https://errors.example/student-not-enrolled',
        title: 'Forbidden',
        status: 403,
        detail: 'Student is not enrolled',
        instance: '/catalog',
        requestId: 'request-1',
      },
      null,
    );

    expect(catalogErrorMessage(error)).toBe('No estás matriculado en este curso.');
  });

  it('explains when the course service is unavailable', () => {
    const error = new HttpErrorResponse({
      status: 503,
      error: { type: 'https://errors.example/course-service-unavailable', status: 503 },
    });

    expect(catalogErrorMessage(error)).toBe(
      'El servicio de cursos no está disponible. Probá más tarde.',
    );
  });

  it('uses a safe fallback for unknown failures', () => {
    expect(catalogErrorMessage(new Error('network'))).toBe(
      'No pudimos abrir la vitrina. Volvé a intentarlo.',
    );
  });
});
