import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { I18nPort } from '../../../../core/i18n';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { RoadmapApiError } from '../roadmap-http/http-roadmap.adapter';
import { roadmapErrorMessage } from './roadmap-error-message';

describe('roadmapErrorMessage', () => {
  let i18n: I18nPort;
  const FALLBACK = 'No se pudo agregar el contenido';

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
    i18n = TestBed.inject(I18nPort);
  });

  it('explains a name that is too short, with the limits the backend sent', () => {
    const err = new RoadmapApiError('addActivity', 400, 'unknown', 'Invalid request content.', {
      detail: 'Invalid request content.',
      backendCode: 'VALIDATION_ERROR',
      fieldErrors: [{ field: 'name', code: 'VALIDATION_TOO_SHORT', params: { min: 3, max: 80 } }],
    });

    expect(roadmapErrorMessage(err, FALLBACK, i18n)).toBe(
      'El nombre tiene que tener entre 3 y 80 caracteres.',
    );
  });

  it('never shows the generic English detail of another validation error', () => {
    const err = new RoadmapApiError('addActivity', 400, 'unknown', 'Invalid request content.', {
      detail: 'Invalid request content.',
      backendCode: 'VALIDATION_ERROR',
      fieldErrors: [{ field: 'sort_order', code: 'VALIDATION_MIN', params: { min: 1 } }],
    });

    expect(roadmapErrorMessage(err, FALLBACK, i18n)).toBe(FALLBACK);
  });

  it("shows the backend's own detail, already in Spanish, for a business error", () => {
    const err = new RoadmapApiError('addActivity', 409, 'unknown', 'x', {
      detail: 'Ya hay un nodo activo con el nombre CI/CD en esta sección.',
      backendCode: 'ROADMAP_NODE_DUPLICATE_NAME',
    });

    expect(roadmapErrorMessage(err, FALLBACK, i18n)).toBe(
      'Ya hay un nodo activo con el nombre CI/CD en esta sección.',
    );
  });

  it('falls back when the backend detail carries a UUID', () => {
    const err = new RoadmapApiError('addActivity', 404, 'unknown', 'x', {
      detail: 'No existe la sección 123e4567-e89b-12d3-a456-426614174000.',
      backendCode: 'ROADMAP_SECTION_NOT_FOUND',
    });

    expect(roadmapErrorMessage(err, FALLBACK, i18n)).toBe(FALLBACK);
  });

  it('also catches an upper-case UUID in the middle of a longer detail', () => {
    const err = new RoadmapApiError('addActivity', 409, 'unknown', 'x', {
      detail:
        'El nodo 123E4567-E89B-12D3-A456-426614174000 ya tiene progreso y no se puede borrar.',
      backendCode: 'ROADMAP_NODE_HAS_PROGRESS',
    });

    expect(roadmapErrorMessage(err, FALLBACK, i18n)).toBe(FALLBACK);
  });

  it('falls back to the translated message, never to the technical text of the adapter', () => {
    const err = new RoadmapApiError('addActivity', 0, 'unknown', 'Http failure response');

    expect(roadmapErrorMessage(err, FALLBACK, i18n)).toBe(FALLBACK);
    expect(roadmapErrorMessage(new Error('boom'), FALLBACK, i18n)).toBe(FALLBACK);
    expect(roadmapErrorMessage(undefined, FALLBACK, i18n)).toBe(FALLBACK);
  });

  it('reads the errors[] of the real 400 the backend answers for a short name', () => {
    const body = {
      detail: 'Invalid request content.',
      status: 400,
      title: 'Bad Request',
      code: 'VALIDATION_ERROR',
      params: {},
      errors: [{ field: 'name', code: 'VALIDATION_TOO_SHORT', params: { min: 3, max: 80 } }],
    };
    const response = new HttpErrorResponse({ status: 400, error: body });
    const err = new RoadmapApiError('addActivity', response.status, 'unknown', 'x', {
      detail: body.detail,
      backendCode: body.code,
      fieldErrors: body.errors,
    });
    expect(err.message).toContain('addActivity');
    expect(roadmapErrorMessage(err, FALLBACK, i18n)).toBe(
      'El nombre tiene que tener entre 3 y 80 caracteres.',
    );
  });
});
