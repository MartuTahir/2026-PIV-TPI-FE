import { HttpErrorResponse } from '@angular/common/http';

import { spanishI18n } from '../../../core/i18n/i18n-testing';
import { ApiError } from '../../../core/models/problem-details.model';
import { nameConflict } from './http-error.testing';
import {
  contentErrorMessage,
  errorDetail,
  errorStatus,
  nameConflictOf,
  userErrorMessage,
} from './http-error.utils';

describe('http error utils', () => {
  it('reads the taken name from the type slug of the problem', () => {
    expect(nameConflictOf(nameConflict('course-base-name-taken'))).toBe('COURSE_BASE_NAME_TAKEN');
    expect(nameConflictOf(nameConflict('course-base-short-name-taken'))).toBe(
      'COURSE_BASE_SHORT_NAME_TAKEN',
    );
    expect(nameConflictOf(nameConflict('course-cohort-name-taken'))).toBe(
      'COURSE_COHORT_NAME_TAKEN',
    );
  });

  it('reads the taken name from code when there is no specific type', () => {
    const error = new HttpErrorResponse({
      status: 409,
      error: { status: 409, code: 'COURSE_COHORT_NAME_TAKEN', message: 'Whatever' },
    });

    expect(nameConflictOf(error)).toBe('COURSE_COHORT_NAME_TAKEN');
  });

  it('ignores the wording of the detail', () => {
    const error = new HttpErrorResponse({
      status: 409,
      error: { message: 'An active Course Base with this name already exists in the institution' },
    });

    expect(nameConflictOf(error)).toBeNull();
    expect(nameConflictOf(nameConflict('conflict'))).toBeNull();
  });

  it('reads status and detail from a problem or a raw response', () => {
    const problem = nameConflict('course-cohort-name-taken');
    const raw = new HttpErrorResponse({ status: 400, error: { message: 'Bad dates' } });

    expect(errorStatus(problem)).toBe(409);
    expect(errorDetail(problem, 'fallback')).toBe('Any wording the backend chooses');
    expect(errorStatus(raw)).toBe(400);
    expect(errorDetail(raw, 'fallback')).toBe('Bad dates');
    expect(errorDetail(new Error('network'), 'fallback')).toBe('fallback');
  });

  describe('userErrorMessage', () => {
    const i18n = spanishI18n();

    it('translates the course code with its params, never the backend detail', () => {
      const error = new HttpErrorResponse({
        status: 400,
        error: {
          status: 400,
          code: 'COURSE_SECTION_NESTING_NOT_ALLOWED',
          params: { max: 5 },
          detail: 'Subsections can only be nested up to 5 levels',
        },
      });

      expect(userErrorMessage(error, i18n, 'fallback')).toBe(
        'Las subsecciones se pueden anidar hasta 5 niveles.',
      );
    });

    it('reads the code of a problem turned into an ApiError', () => {
      const error = new ApiError(
        {
          type: 'about:blank',
          title: 'Bad Request',
          status: 400,
          detail: 'SECTION_COMPLETED dependencies cannot form a cycle',
          instance: '/api/sections/7aa28d82-c436-48e1-8181-c530ec214f89/restrictions',
          requestId: '',
          code: 'COURSE_SECTION_RESTRICTION_CYCLE',
          params: {},
        },
        null,
      );

      expect(userErrorMessage(error, i18n, 'fallback')).toContain('se formaría un ciclo');
    });

    it('falls back for an unknown code or a plain error', () => {
      const unknown = new HttpErrorResponse({
        status: 400,
        error: { status: 400, code: 'VALIDATION_ERROR', detail: 'id 7aa28d82 is invalid' },
      });

      expect(userErrorMessage(unknown, i18n, 'fallback')).toBe('fallback');
      expect(userErrorMessage(new Error('GET /api/x/7aa28d82 failed'), i18n, 'fallback')).toBe(
        'fallback',
      );
    });
  });

  describe('contentErrorMessage', () => {
    const i18n = spanishI18n();

    it('returns the clear file type message when the backend rejects file type with 400', () => {
      const error = new HttpErrorResponse({
        status: 400,
        error: {
          detail: 'Allowed types: PDF, DOC, DOCX, TXT, PNG, JPEG and WEBP, HTML, Markdown.',
        },
      });

      expect(contentErrorMessage(error, i18n)).toBe(
        'Tipo de archivo no permitido. Podés subir PDF, Word, Excel, PowerPoint, CSV, TXT, Markdown (.md) o imágenes (PNG, JPG, WEBP).',
      );
    });

    it('returns contentInvalid for generic 400 errors without type rejection details', () => {
      const error = new HttpErrorResponse({
        status: 400,
        error: { detail: 'Other invalid input' },
      });

      expect(contentErrorMessage(error, i18n)).toBe(
        'El recurso no es válido. Revisá sus datos e intentá nuevamente.',
      );
    });

    it('returns contentForbidden when status is 403', () => {
      const error = new HttpErrorResponse({ status: 403 });

      expect(contentErrorMessage(error, i18n)).toBe(
        'No tenés permisos para administrar recursos en esta sección.',
      );
    });
  });
});
