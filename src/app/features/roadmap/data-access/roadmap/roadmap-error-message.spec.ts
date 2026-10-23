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

  it('explains a duplicated node name in its own words, not with the backend detail', () => {
    const err = new RoadmapApiError('addActivity', 409, 'unknown', 'x', {
      detail: 'Ya hay un nodo activo con el nombre CI/CD en esta sección.',
      backendCode: 'ROADMAP_NODE_DUPLICATE_NAME',
    });

    expect(roadmapErrorMessage(err, FALLBACK, i18n)).toBe(
      'Ya hay un nodo con ese nombre en esta sección. Elegí otro nombre.',
    );
  });

  it('never shows the raw backend detail, even when it is in Spanish', () => {
    const err = new RoadmapApiError('addActivity', 500, 'unknown', 'x', {
      detail: 'Falló la consulta a tpi-courses para la sección de Materias.',
      backendCode: 'ROADMAP_INTERNAL',
    });

    expect(roadmapErrorMessage(err, FALLBACK, i18n)).toBe(FALLBACK);
  });

  it('maps a 403, a 404 and a 409 to translated explanations that say what to do', () => {
    const detail = 'No existe la sección 123e4567-e89b-12d3-a456-426614174000.';
    const of = (status: number): string =>
      roadmapErrorMessage(
        new RoadmapApiError('addActivity', status, 'unknown', 'x', { detail }),
        FALLBACK,
        i18n,
      );

    expect(of(403)).toBe('No tenés permiso para hacer este cambio en el roadmap.');
    expect(of(404)).toContain('Recargá la página');
    expect(of(409)).toContain('Recargá la página');
    for (const status of [403, 404, 409]) expect(of(status)).not.toContain('123e4567');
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
  it('keeps the existing unit and created-challenge messages free of internal service names (audit ERR-280, ERR-281)', () => {
    expect(i18n.t('roadmapNodes.unitMissing')).toBe(
      'Esta sección no es una unidad del roadmap del curso, así que todavía no puede tener desafíos.',
    );
    expect(i18n.t('roadmapNodes.createdChallengeMissing')).toBe(
      'No se encontró el desafío creado para asignarlo al nodo. Asignalo desde la lista cuando esté listo.',
    );
  });
});
