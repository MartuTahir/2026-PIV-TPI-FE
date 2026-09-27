import { HttpErrorResponse } from '@angular/common/http';

import { mapApiError, mapOffer } from './catalog-manage.service';

describe('mapOffer', () => {
  const rawBase = {
    id: 1,
    courseId: 'COURSE_PROG4_2026',
    templateId: 'tpl-shield-base',
    itemType: 'SHIELD' as const,
    name: 'Escudo Rúnico',
    description: 'Protege al alumno',
    coinPrice: 350,
    unitsSold: 3,
    limitedStock: true,
    active: true,
    configuration: {
      charges: 2,
      applicableChallenges: 'ALL' as const,
      effectSummary: 'Absorbs 2 hits',
    },
  };

  it('maps the backend display fields name/description to customName/customDescription', () => {
    const offer = mapOffer(rawBase);

    expect(offer.customName).toBe('Escudo Rúnico');
    expect(offer.customDescription).toBe('Protege al alumno');
  });

  it('treats a null totalStock/availableStock as unlimited (undefined), not 0', () => {
    const offer = mapOffer({ ...rawBase, totalStock: null, availableStock: null });

    expect(offer.totalStock).toBeUndefined();
    expect(offer.availableStock).toBeUndefined();
  });

  it('keeps a finite availableStock as-is', () => {
    const offer = mapOffer({ ...rawBase, totalStock: 10, availableStock: 7 });

    expect(offer.availableStock).toBe(7);
  });

  it('passes through the backend-computed effectSummary instead of recomputing it', () => {
    const offer = mapOffer(rawBase);

    expect(offer.effectSummary).toBe('Absorbs 2 hits');
  });

  it('maps a null description to undefined', () => {
    const offer = mapOffer({ ...rawBase, description: null });

    expect(offer.customDescription).toBeUndefined();
  });
});

describe('mapApiError', () => {
  function errorResponse(body: unknown): HttpErrorResponse {
    return new HttpErrorResponse({ error: body, status: 400, statusText: 'Bad Request' });
  }

  it('extracts the problem+json detail', () => {
    const { detail } = mapApiError(
      errorResponse({ detail: 'Stock cannot be reduced below units sold' }),
    );

    expect(detail).toBe('Stock cannot be reduced below units sold');
  });

  it('maps top-level field errors by name', () => {
    const { fieldErrors } = mapApiError(
      errorResponse({
        errors: [{ field: 'totalStock', message: 'must not be lower than unitsSold' }],
      }),
    );

    expect(fieldErrors['totalStock']).toBe('must not be lower than unitsSold');
  });

  it('strips the configuration. prefix from nested field errors', () => {
    const { fieldErrors } = mapApiError(
      errorResponse({
        errors: [{ field: 'configuration.charges', message: 'Este campo es requerido' }],
      }),
    );

    expect(fieldErrors['charges']).toBe('Este campo es requerido');
    expect(fieldErrors['configuration.charges']).toBeUndefined();
  });

  it('returns an empty fieldErrors map when the body has none', () => {
    const { fieldErrors, detail } = mapApiError(errorResponse(null));

    expect(fieldErrors).toEqual({});
    expect(detail).toBeUndefined();
  });
});
