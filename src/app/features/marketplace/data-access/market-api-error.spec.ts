import { spanishI18n } from '../../../core/i18n/i18n-testing';
import { HttpErrorResponse } from '@angular/common/http';

import {
  ApiError,
  ProblemDetails,
  problemTypeSlug,
} from '../../../core/models/problem-details.model';
import {
  extractMarketSlug,
  isCourseClosedError,
  isMarketForbidden,
  marketErrorMessage,
  marketProblemOf,
} from './market-api-error';

/** Builds the ApiError that authInterceptor throws for a tpi-market problem+json response. */
function apiError(
  slug: string,
  status: number,
  detail: string,
  errors?: { field: string; message: string; code?: unknown }[],
): ApiError {
  const problem = {
    type: `https://tpi.utn.frc/errors/${slug}`,
    title: 'Error',
    status,
    detail,
    instance: '/api/market/courses/COURSE_PROG4_2026/catalog/manage',
    requestId: 'request-1',
    errors,
  } as ProblemDetails;
  return new ApiError(problem, problemTypeSlug(problem));
}

const i18n = spanishI18n();

describe('marketProblemOf', () => {
  it('reads status, detail and field errors from the ApiError thrown by authInterceptor', () => {
    const problem = marketProblemOf(
      apiError('validation-error', 400, 'La solicitud contiene campos inválidos.', [
        { field: 'configuration.multiplier', message: 'debe ser al menos 1.10' },
      ]),
    );

    expect(problem).toEqual({
      status: 400,
      detail: 'La solicitud contiene campos inválidos.',
      errors: [{ field: 'configuration.multiplier', message: 'debe ser al menos 1.10' }],
    });
  });

  it('keeps the code of a field error when tpi-market sends one', () => {
    const problem = marketProblemOf(
      apiError('validation-error', 400, 'La solicitud contiene campos inválidos.', [
        {
          field: 'closesAt',
          message: 'debe ser una fecha futura',
          code: 'VALIDATION_INVALID_VALUE',
        },
        { field: 'title', message: 'no debe estar vacío', code: 42 },
      ]),
    );

    expect(problem?.errors).toEqual([
      { field: 'closesAt', message: 'debe ser una fecha futura', code: 'VALIDATION_INVALID_VALUE' },
      { field: 'title', message: 'no debe estar vacío' },
    ]);
  });

  it('returns no field errors when the ApiError has none', () => {
    const problem = marketProblemOf(apiError('catalog-offer-not-found', 404, 'No existe'));

    expect(problem?.status).toBe(404);
    expect(problem?.errors).toEqual([]);
  });

  it('reads the status of a response that is not problem+json', () => {
    const problem = marketProblemOf(
      new HttpErrorResponse({ status: 504, error: 'Gateway Timeout' }),
    );

    expect(problem).toEqual({ status: 504, detail: undefined, errors: [] });
  });

  it('looks the problem up in the cause when the error comes wrapped', () => {
    const wrapped = Object.assign(new Error('wrapped'), {
      cause: apiError('student-not-enrolled', 403, 'No cursás la materia'),
    });

    expect(marketProblemOf(wrapped)?.status).toBe(403);
  });

  it('returns undefined for an error that carries no HTTP information', () => {
    expect(marketProblemOf(new Error('boom'))).toBeUndefined();
    expect(marketProblemOf(null)).toBeUndefined();
    expect(marketProblemOf('boom')).toBeUndefined();
  });
});

describe('isCourseClosedError', () => {
  it('is true only for an ApiError with the course-closed slug', () => {
    expect(isCourseClosedError(apiError('course-closed', 403, 'Curso cerrado'))).toBe(true);
    expect(isCourseClosedError(apiError('access-denied', 403, 'No autorizado'))).toBe(false);
    expect(isCourseClosedError(new HttpErrorResponse({ status: 403 }))).toBe(false);
  });
});

describe('isMarketForbidden', () => {
  it('is true for an ApiError with the access-denied slug', () => {
    expect(isMarketForbidden(apiError('access-denied', 403, 'No autorizado'))).toBe(true);
  });

  it('is true for an ApiError with the professor-not-assigned slug', () => {
    expect(
      isMarketForbidden(apiError('professor-not-assigned', 403, 'No estás asignado a este curso')),
    ).toBe(true);
  });

  it('is false for a 403 ApiError with slug pending-account (not an access-denied response)', () => {
    expect(isMarketForbidden(apiError('pending-account', 403, 'No autorizado'))).toBe(false);
  });

  it('is false for a 403 ApiError with slug password-change-required', () => {
    expect(isMarketForbidden(apiError('password-change-required', 403, 'No autorizado'))).toBe(
      false,
    );
  });

  it('is false for a 403 ApiError with slug onboarding-pending', () => {
    expect(isMarketForbidden(apiError('onboarding-pending', 403, 'No autorizado'))).toBe(false);
  });

  it('is true for an HttpErrorResponse with status 403 (no slug to narrow on)', () => {
    expect(isMarketForbidden(new HttpErrorResponse({ status: 403 }))).toBe(true);
  });

  it('is false for a 400 ApiError', () => {
    expect(isMarketForbidden(apiError('validation-error', 400, 'Campos inválidos'))).toBe(false);
  });

  it('is false for a 500 HttpErrorResponse', () => {
    expect(isMarketForbidden(new HttpErrorResponse({ status: 500 }))).toBe(false);
  });

  it('is false when there is no HTTP information', () => {
    expect(isMarketForbidden(undefined)).toBe(false);
    expect(isMarketForbidden(new Error('boom'))).toBe(false);
  });
});

describe('marketErrorMessage', () => {
  it('shows the problem detail', () => {
    expect(
      marketErrorMessage(i18n, apiError('validation-error', 400, 'Campos inválidos'), 'fallback'),
    ).toBe('Campos inválidos');
  });

  it('shows the default message instead of a detail with a technical id', () => {
    const details = [
      'Offer 3f2b1c9e-8a7d-4e6f-9b0a-1c2d3e4f5a6b not found',
      'Order with id 42 is not cancellable',
      'Oferta #17 agotada',
    ];
    for (const detail of details) {
      expect(marketErrorMessage(i18n, apiError('conflict', 409, detail), 'fallback')).toBe(
        'fallback',
      );
    }
  });

  it('shows the real status when there is no detail', () => {
    expect(marketErrorMessage(i18n, new HttpErrorResponse({ status: 502 }), 'fallback')).toBe(
      'La solicitud falló (estado 502).',
    );
  });

  it('shows a connection message when there was no response', () => {
    expect(marketErrorMessage(i18n, new HttpErrorResponse({ status: 0 }), 'fallback')).toBe(
      'No pudimos conectar con el Mercado. Probá de nuevo en unos momentos.',
    );
  });

  it('shows the Spanish default message instead of a technical English one', () => {
    expect(
      marketErrorMessage(
        i18n,
        new Error('SSE connection closed for order 1'),
        'No pudimos cargar.',
      ),
    ).toBe('No pudimos cargar.');
    expect(marketErrorMessage(i18n, undefined, 'No pudimos cargar.')).toBe('No pudimos cargar.');
  });
});

describe('malformed market field errors', () => {
  it('filters invalid entries rather than crashing error rendering', () => {
    const error = new HttpErrorResponse({
      status: 400,
      error: {
        detail: 'Check the form',
        errors: [
          null,
          'invalid',
          { field: 'offerId', message: 'Required' },
          { field: 12, message: 'Invalid' },
        ],
      },
    });
    expect(marketProblemOf(error)?.errors).toEqual([{ field: 'offerId', message: 'Required' }]);
  });
});

describe('extractMarketSlug', () => {
  it('extracts slug from ApiError', () => {
    const error = apiError('goal-already-funded', 400, 'Meta completada');
    expect(extractMarketSlug(error)).toBe('goal-already-funded');
  });

  it('extracts slug from HttpErrorResponse with problem json', () => {
    const error = new HttpErrorResponse({
      status: 400,
      error: {
        type: 'https://tpi.utn.frc/errors/goal-duration-exceeded',
        detail: 'Exceeded',
      },
    });
    expect(extractMarketSlug(error)).toBe('goal-duration-exceeded');
  });

  it('extracts slug from wrapped error with cause', () => {
    const wrapped = Object.assign(new Error('wrapper'), {
      cause: apiError('contribution-below-minimum', 400, 'Monto insuficiente'),
    });
    expect(extractMarketSlug(wrapped)).toBe('contribution-below-minimum');
  });
});

describe('marketErrorMessage for goals', () => {
  it('translates goal-specific error slugs', () => {
    expect(marketErrorMessage(i18n, apiError('goal-already-funded', 400, ''), 'fallback')).toBe(
      'La meta colectiva ya alcanzó su objetivo de recaudación.',
    );

    expect(marketErrorMessage(i18n, apiError('goal-duration-exceeded', 400, ''), 'fallback')).toBe(
      'La fecha límite supera la duración máxima permitida (2 meses).',
    );

    expect(
      marketErrorMessage(i18n, apiError('reward-item-type-not-allowed', 400, ''), 'fallback'),
    ).toBe('Solo se permiten ítems tipo escudo o potenciador por examen.');
  });
});
