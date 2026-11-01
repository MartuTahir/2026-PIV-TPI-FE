import { HttpErrorResponse } from '@angular/common/http';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { describe, expect, it } from 'vitest';
import { ApiError, ProblemDetails } from '../models/problem-details.model';
import {
  bindProblemErrors,
  clearServerErrors,
  extractProblemFieldErrors,
  getServerError,
  hasServerError,
  SERVER_ERROR_CODES_KEY,
  SERVER_ERROR_KEY,
} from './bind-problem-errors';

describe('extractProblemFieldErrors', () => {
  it('returns empty array when error is null or undefined', () => {
    expect(extractProblemFieldErrors(null)).toEqual([]);
    expect(extractProblemFieldErrors(undefined)).toEqual([]);
    expect(extractProblemFieldErrors('something went wrong')).toEqual([]);
  });

  it('extracts errors from an ApiError instance', () => {
    const problem: ProblemDetails = {
      type: 'https://api.tpi.utn.edu.ar/errors/validation',
      title: 'Validation error',
      status: 422,
      detail: 'Invalid payload',
      instance: '/api/users',
      requestId: 'req-123',
      errors: [
        { field: 'email', code: 'DUPLICATE_EMAIL', params: {} },
        { field: 'role', code: 'INVALID_ROLE', params: {} },
      ],
    };
    const apiError = new ApiError(problem, 'validation');
    const result = extractProblemFieldErrors(apiError);

    expect(result).toHaveLength(2);
    expect(result[0]).toEqual({ field: 'email', code: 'DUPLICATE_EMAIL', params: {} });
    expect(result[1]).toEqual({ field: 'role', code: 'INVALID_ROLE', params: {} });
  });

  it('extracts errors from an HttpErrorResponse with error body containing errors', () => {
    const httpError = new HttpErrorResponse({
      error: {
        status: 422,
        errors: [{ field: 'name', code: 'NAME_TOO_SHORT', params: {} }],
      },
      status: 422,
    });
    const result = extractProblemFieldErrors(httpError);

    expect(result).toEqual([{ field: 'name', code: 'NAME_TOO_SHORT', params: {} }]);
  });

  it('extracts errors from an object with nested problem.errors and normalizes missing params', () => {
    const error = {
      problem: {
        errors: [{ field: 'code', code: 'INVALID_CODE' }],
      },
    };
    const result = extractProblemFieldErrors(error);

    expect(result).toEqual([{ field: 'code', code: 'INVALID_CODE', params: {} }]);
  });

  it('filters out malformed field error items', () => {
    const raw = {
      errors: [
        { field: 'valid', code: 'OK' },
        { field: 123, code: 'INVALID' },
        { field: 'missing_code' },
        null,
      ],
    };
    const result = extractProblemFieldErrors(raw);

    expect(result).toEqual([{ field: 'valid', code: 'OK', params: {} }]);
  });
});

describe('bindProblemErrors', () => {
  function createTestForm(): FormGroup {
    return new FormGroup({
      email: new FormControl(''),
      userName: new FormControl(''),
      role: new FormControl('student'),
      profile: new FormGroup({
        bio: new FormControl(''),
      }),
    });
  }

  it('binds backend field error to matching control and marks it as touched', () => {
    const form = createTestForm();
    const error = {
      errors: [{ field: 'email', code: 'DUPLICATE_EMAIL' }],
    };

    const bound = bindProblemErrors(form, error);

    expect(bound).toBe(true);
    const emailControl = form.get('email');
    expect(emailControl?.touched).toBe(true);
    expect(emailControl?.errors).toEqual({
      DUPLICATE_EMAIL: true,
      [SERVER_ERROR_KEY]: 'DUPLICATE_EMAIL',
      [SERVER_ERROR_CODES_KEY]: { DUPLICATE_EMAIL: true },
    });
  });

  it('does not mark control as touched when markAsTouched is false', () => {
    const form = createTestForm();
    const error = {
      errors: [{ field: 'email', code: 'DUPLICATE_EMAIL' }],
    };

    const bound = bindProblemErrors(form, error, { markAsTouched: false });

    expect(bound).toBe(true);
    const emailControl = form.get('email');
    expect(emailControl?.touched).toBe(false);
    expect(emailControl?.hasError('DUPLICATE_EMAIL')).toBe(true);
  });

  it('resolves snake_case backend fields to camelCase controls', () => {
    const form = createTestForm();
    const error = {
      errors: [{ field: 'user_name', code: 'NAME_TAKEN' }],
    };

    const bound = bindProblemErrors(form, error);

    expect(bound).toBe(true);
    const userControl = form.get('userName');
    expect(userControl?.hasError('NAME_TAKEN')).toBe(true);
    expect(getServerError(userControl!)).toBe('NAME_TAKEN');
  });

  it('resolves field names using custom fieldMap option', () => {
    const form = createTestForm();
    const error = {
      errors: [{ field: 'contact_address', code: 'INVALID_CONTACT' }],
    };

    const bound = bindProblemErrors(form, error, {
      fieldMap: { contact_address: 'email' },
    });

    expect(bound).toBe(true);
    const emailControl = form.get('email');
    expect(emailControl?.hasError('INVALID_CONTACT')).toBe(true);
  });

  it('preserves existing client-side errors when adding server errors', () => {
    const form = new FormGroup({
      email: new FormControl('', Validators.required),
    });
    form.get('email')?.updateValueAndValidity();
    expect(form.get('email')?.hasError('required')).toBe(true);

    const error = {
      errors: [{ field: 'email', code: 'EMAIL_BLOCKED' }],
    };

    bindProblemErrors(form, error);

    const emailControl = form.get('email')!;
    expect(emailControl.hasError('required')).toBe(true);
    expect(emailControl.hasError('EMAIL_BLOCKED')).toBe(true);
    expect(emailControl.errors?.[SERVER_ERROR_KEY]).toBe('EMAIL_BLOCKED');
  });

  it('accumulates multiple server errors on the same control', () => {
    const form = createTestForm();
    const error = {
      errors: [
        { field: 'email', code: 'TOO_SHORT' },
        { field: 'email', code: 'INVALID_DOMAIN' },
      ],
    };

    bindProblemErrors(form, error);

    const emailControl = form.get('email')!;
    expect(emailControl.hasError('TOO_SHORT')).toBe(true);
    expect(emailControl.hasError('INVALID_DOMAIN')).toBe(true);
    expect(hasServerError(emailControl, 'TOO_SHORT')).toBe(true);
    expect(hasServerError(emailControl, 'INVALID_DOMAIN')).toBe(true);
  });

  it('resolves nested controls via dot-separated path', () => {
    const form = createTestForm();
    const error = {
      errors: [{ field: 'profile.bio', code: 'BIO_TOO_LONG' }],
    };

    const bound = bindProblemErrors(form, error);

    expect(bound).toBe(true);
    const bioControl = form.get('profile.bio')!;
    expect(bioControl.hasError('BIO_TOO_LONG')).toBe(true);
    expect(bioControl.touched).toBe(true);
  });

  it('returns false when no fields match any control', () => {
    const form = createTestForm();
    const error = {
      errors: [{ field: 'non_existent', code: 'SOME_ERROR' }],
    };

    const bound = bindProblemErrors(form, error);

    expect(bound).toBe(false);
  });

  it('returns false when error has no field errors', () => {
    const form = createTestForm();

    expect(bindProblemErrors(form, null)).toBe(false);
    expect(bindProblemErrors(form, {})).toBe(false);
    expect(bindProblemErrors(form, { errors: [] })).toBe(false);
  });

  it('clears previous server errors on subsequent bind calls by default', () => {
    const form = createTestForm();

    bindProblemErrors(form, {
      errors: [{ field: 'email', code: 'FIRST_ERROR' }],
    });
    expect(form.get('email')?.hasError('FIRST_ERROR')).toBe(true);

    bindProblemErrors(form, {
      errors: [{ field: 'role', code: 'ROLE_ERROR' }],
    });

    expect(form.get('email')?.hasError('FIRST_ERROR')).toBe(false);
    expect(form.get('email')?.errors).toBeNull();
    expect(form.get('role')?.hasError('ROLE_ERROR')).toBe(true);
  });
});

describe('clearServerErrors', () => {
  it('clears server error from a single control while keeping local validation errors', () => {
    const control = new FormControl('', Validators.required);
    control.updateValueAndValidity();
    control.setErrors({
      ...control.errors,
      SERVER_INVALID: true,
      [SERVER_ERROR_KEY]: 'SERVER_INVALID',
      [SERVER_ERROR_CODES_KEY]: { SERVER_INVALID: true },
    });

    expect(control.hasError('required')).toBe(true);
    expect(control.hasError('SERVER_INVALID')).toBe(true);

    clearServerErrors(control);

    expect(control.hasError('SERVER_INVALID')).toBe(false);
    expect(control.hasError(SERVER_ERROR_KEY)).toBe(false);
    expect(control.hasError('required')).toBe(true);
  });

  it('clears server errors recursively in a FormGroup', () => {
    const form = new FormGroup({
      first: new FormControl(''),
      second: new FormControl(''),
    });

    bindProblemErrors(form, {
      errors: [
        { field: 'first', code: 'ERR_1' },
        { field: 'second', code: 'ERR_2' },
      ],
    });

    expect(hasServerError(form.get('first')!)).toBe(true);
    expect(hasServerError(form.get('second')!)).toBe(true);

    clearServerErrors(form);

    expect(hasServerError(form.get('first')!)).toBe(false);
    expect(hasServerError(form.get('second')!)).toBe(false);
    expect(form.get('first')?.errors).toBeNull();
    expect(form.get('second')?.errors).toBeNull();
  });

  it('does nothing when control has no errors or no server error', () => {
    const control = new FormControl('valid-value');
    clearServerErrors(control);
    expect(control.errors).toBeNull();

    const localOnly = new FormControl('', Validators.required);
    localOnly.updateValueAndValidity();
    clearServerErrors(localOnly);
    expect(localOnly.hasError('required')).toBe(true);
  });
});

describe('hasServerError and getServerError', () => {
  it('identifies server error presence and specific error codes', () => {
    const control = new FormControl('');
    expect(hasServerError(control)).toBe(false);
    expect(getServerError(control)).toBeNull();

    control.setErrors({
      CUSTOM_CODE: true,
      [SERVER_ERROR_KEY]: 'CUSTOM_CODE',
    });

    expect(hasServerError(control)).toBe(true);
    expect(hasServerError(control, 'CUSTOM_CODE')).toBe(true);
    expect(hasServerError(control, 'OTHER_CODE')).toBe(false);
    expect(getServerError(control)).toBe('CUSTOM_CODE');
  });
});
