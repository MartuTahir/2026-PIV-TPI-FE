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

    const message = roadmapErrorMessage(err, FALLBACK, i18n);
    expect(message).not.toMatch(/tpi-courses|Materias/);
    expect(message).toContain('intentá de nuevo en unos minutos');
  });

  const failing = (
    status: number,
    extra: { backendCode?: string } = {},
    code = 'unknown',
  ): RoadmapApiError => new RoadmapApiError('removeActivity', status, code, 'x', extra);

  it.each([
    ['ROADMAP_NODE_HAS_PROGRESS', 'hay estudiantes con progreso'],
    ['ROADMAP_NODE_DUPLICATE_NAME', 'Elegí otro nombre'],
    ['ROADMAP_NODE_NOT_FOUND', 'Recargá la página'],
    ['ROADMAP_SECTION_NOT_FOUND', 'Recargá la página'],
  ])('explains the business rejection %s and says what to do', (backendCode, expected) => {
    const message = roadmapErrorMessage(failing(409, { backendCode }), FALLBACK, i18n);

    expect(message).toContain(expected);
    expect(message).not.toBe(FALLBACK);
  });

  it.each([
    ['section.cannot-move', 'Probá con otra posición'],
    ['node.cannot-move', 'Probá con otra posición'],
    ['node.rule-combined', 'editor de reglas'],
    ['node.not-found', 'Recargá la página'],
    ['roadmap.name-taken', 'Elegí otro'],
    ['roadmap.conflict', ''],
  ])('explains the code %s that the adapter or the service stamps', (code, expected) => {
    const message = roadmapErrorMessage(failing(400, {}, code), FALLBACK, i18n);

    expect(message).toContain(expected);
    expect(message).not.toBe(FALLBACK);
    expect(message).not.toMatch(/backend|Materias|Motor/i);
  });

  it('answers a business code before the status', () => {
    const message = roadmapErrorMessage(
      failing(403, { backendCode: 'ROADMAP_NODE_HAS_PROGRESS' }),
      FALLBACK,
      i18n,
    );

    expect(message).toContain('hay estudiantes con progreso');
  });

  it('tells a permission denial what to do: ask the teacher in charge or sign in again', () => {
    const message = roadmapErrorMessage(failing(403), FALLBACK, i18n);

    expect(message).toContain('Pedile acceso al docente a cargo');
    expect(message).toContain('volvé a iniciar sesión');
  });

  it('asks to sign in again on a 401', () => {
    expect(roadmapErrorMessage(failing(401), FALLBACK, i18n)).toContain('Volvé a iniciar sesión');
  });

  it('maps a 404 and a 409 to explanations that say what to do, without ids', () => {
    for (const status of [404, 409]) {
      const err = new RoadmapApiError('addActivity', status, 'unknown', 'x', {
        detail: 'No existe la sección 123e4567-e89b-12d3-a456-426614174000.',
      });
      const message = roadmapErrorMessage(err, FALLBACK, i18n);
      expect(message).toContain('Recargá la página');
      expect(message).not.toContain('123e4567');
    }
  });

  it.each([0, 408, 425, 429, 500, 502, 503, 504])(
    'tells a temporary failure (%i) to retry later instead of blaming the data',
    status => {
      const message = roadmapErrorMessage(failing(status), FALLBACK, i18n);

      expect(message).toContain('Revisá tu conexión e intentá de nuevo en unos minutos');
      expect(message).not.toBe(FALLBACK);
    },
  );

  it('keeps the operation fallback for any other 4xx', () => {
    expect(roadmapErrorMessage(failing(422), FALLBACK, i18n)).toBe(FALLBACK);
  });

  it('falls back to the translated message, never to the technical text of the adapter', () => {
    const err = new RoadmapApiError('addActivity', 0, 'unknown', 'Http failure response');

    const message = roadmapErrorMessage(err, FALLBACK, i18n);
    expect(message).not.toContain('Http failure');
    expect(message).toContain('Revisá tu conexión');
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
