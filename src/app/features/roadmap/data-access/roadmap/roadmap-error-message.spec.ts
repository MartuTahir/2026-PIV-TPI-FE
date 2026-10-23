import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { I18nPort } from '../../../../core/i18n';
import { FakeI18nPort, provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { RoadmapApiError, toRoadmapApiError } from '../roadmap-http/http-roadmap.adapter';
import { roadmapErrorMessage, roadmapPartialErrorMessage } from './roadmap-error-message';

describe('roadmapErrorMessage', () => {
  let i18n: I18nPort;
  const FALLBACK = 'No se pudo agregar el contenido';

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
    i18n = TestBed.inject(I18nPort);
  });

  it('uses the shared dictionary and preserves the backend interpolation params', () => {
    const translated = new FakeI18nPort({
      'errors.byCode.ROADMAP_NODE_RETRIES_OUT_OF_RANGE': 'Maximum retries: {{ maxRetries }}',
    });
    const err = toRoadmapApiError(
      'save',
      new HttpErrorResponse({
        status: 400,
        error: {
          code: 'ROADMAP_NODE_RETRIES_OUT_OF_RANGE',
          params: { maxRetries: 2 },
          detail: 'SQL secret',
        },
      }),
    );
    expect(err.params).toEqual({ maxRetries: 2 });
    expect(roadmapErrorMessage(err, FALLBACK, translated)).toBe('Maximum retries: 2');
  });

  it('preserves the legacy cause when the adapter marks a partial failure', () => {
    const err = toRoadmapApiError(
      'link',
      new HttpErrorResponse({
        status: 409,
        error: {
          type: 'https://tpi.utn.frc/errors/node.content-not-published',
          detail: 'SQL secret',
        },
      }),
      'content-link-failed',
    );
    expect(err.code).toBe('content-link-failed');
    expect(err.backendCode).toBe('node.content-not-published');
    expect(roadmapPartialErrorMessage(err, 'Saved.', i18n)).toContain('Saved.');
    expect(roadmapPartialErrorMessage(err, 'Saved.', i18n)).toContain(
      i18n.t('errors.byCode.ROADMAP_NODE_CONTENT_NOT_PUBLISHED'),
    );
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

    expect(roadmapErrorMessage(err, FALLBACK, i18n)).toContain(i18n.t('errors.byStatus.400'));
  });

  it('translates a business code without rendering server detail', () => {
    const err = new RoadmapApiError('addActivity', 409, 'unknown', 'x', {
      detail: 'Ya hay un nodo activo con el nombre CI/CD en esta sección.',
      backendCode: 'ROADMAP_NODE_DUPLICATE_NAME',
    });

    expect(roadmapErrorMessage(err, FALLBACK, i18n)).toBe(
      i18n.t('errors.byCode.ROADMAP_NODE_DUPLICATE_NAME'),
    );
  });

  it('falls back when the backend detail carries a UUID', () => {
    const err = new RoadmapApiError('addActivity', 404, 'unknown', 'x', {
      detail: 'No existe la sección 123e4567-e89b-12d3-a456-426614174000.',
      backendCode: 'ROADMAP_SECTION_NOT_FOUND',
    });

    expect(roadmapErrorMessage(err, FALLBACK, i18n)).toContain(FALLBACK);
    expect(roadmapErrorMessage(err, FALLBACK, i18n)).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-/i);
  });

  it('also catches an upper-case UUID in the middle of a longer detail', () => {
    const err = new RoadmapApiError('addActivity', 409, 'unknown', 'x', {
      detail:
        'El nodo 123E4567-E89B-12D3-A456-426614174000 ya tiene progreso y no se puede borrar.',
      backendCode: 'ROADMAP_NODE_HAS_PROGRESS',
    });

    expect(roadmapErrorMessage(err, FALLBACK, i18n)).toContain(FALLBACK);
    expect(roadmapErrorMessage(err, FALLBACK, i18n)).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-/i);
  });

  it('falls back to the translated message, never to the technical text of the adapter', () => {
    const err = new RoadmapApiError('addActivity', 0, 'unknown', 'Http failure response');

    expect(roadmapErrorMessage(err, FALLBACK, i18n)).toContain(
      i18n.t('roadmapStore.networkFailed'),
    );
    expect(roadmapErrorMessage(new Error('boom'), FALLBACK, i18n)).toBe(FALLBACK);
    expect(roadmapErrorMessage(undefined, FALLBACK, i18n)).toBe(FALLBACK);
  });

  it.each([0, 400, 401, 403, 404, 409, 429, 500, 503])(
    'explains status %s without exposing transport details',
    status => {
      const error = new RoadmapApiError('save', status, 'unknown', 'SQL secret /api/private', {
        detail: 'SQL secret /api/private',
      });
      const message = roadmapErrorMessage(error, FALLBACK, i18n);
      expect(message).not.toContain('SQL');
      expect(message).not.toContain('/api/');
      expect(message.length).toBeGreaterThan(FALLBACK.length);
    },
  );

  it.each([
    ['ROADMAP_NODE_BOUNDARY_REQUIRED', 'boundaryRequired'],
    ['ROADMAP_NODE_LEAVES_WITHOUT_PATH', 'pathRequired'],
    ['ROADMAP_RULE_TOO_DEEP', 'ruleDepth'],
    ['ROADMAP_SECTION_PREREQUISITE_INVALID', 'unitPrerequisite'],
    ['ROADMAP_AVAILABILITY_WINDOW_INVALID', 'availabilityWindow'],
    ['ROADMAP_DATE_RESTRICTED', 'dateRestricted'],
    ['ROADMAP_STUDENT_NOT_ENROLLED', 'notEnrolled'],
    ['ROADMAP_RELATION_DUPLICATE', 'duplicateConnection'],
    ['node.retries-out-of-range', 'retries'],
  ])('explains %s using the confirmed business cause', code => {
    const error = new RoadmapApiError('save', 409, code, 'raw server text');
    expect(roadmapErrorMessage(error, FALLBACK, i18n)).toBe(
      i18n.t(
        `errors.byCode.${code === 'node.retries-out-of-range' ? 'ROADMAP_NODE_RETRIES_OUT_OF_RANGE' : code}`,
      ),
    );
  });

  it('keeps the saved result when a later step fails with a known code', () => {
    const error = new RoadmapApiError('link', 409, 'content-link-failed', 'SQL text', {
      backendCode: 'ROADMAP_NODE_CONTENT_NOT_PUBLISHED',
    });
    const saved = i18n.t('roadmapStore.linkFailedOnCreate');
    const message = roadmapPartialErrorMessage(error, saved, i18n);
    expect(message).toContain(saved);
    expect(message).toContain(i18n.t('errors.byCode.ROADMAP_NODE_CONTENT_NOT_PUBLISHED'));
    expect(message).not.toContain('SQL');
  });

  it('keeps the saved result and explains a follow-up network failure', () => {
    const saved = i18n.t('roadmapStore.unlinkAfterMoveFailed');
    const error = new RoadmapApiError('rules', 0, 'unknown', 'Http failure /api/private');
    const message = roadmapPartialErrorMessage(error, saved, i18n);
    expect(message).toContain(saved);
    expect(message).toContain(i18n.t('roadmapStore.networkFailed'));
    expect(message).not.toContain('/api/');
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
