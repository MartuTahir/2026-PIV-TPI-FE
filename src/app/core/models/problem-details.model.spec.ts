import { describe, expect, it } from 'vitest';

import en from '../../../assets/i18n/en.json';
import es from '../../../assets/i18n/es.json';
import { FakeI18nPort } from '../i18n/i18n-testing';
import {
  ApiError,
  codeToSlug,
  ERROR_MESSAGES,
  ErrorTypeSlug,
  ProblemDetails,
  errorMessageKey,
  problemSlug,
  problemTypeSlug,
  toProblemDetails,
  translatedAgreedMessage,
} from './problem-details.model';

function problem(slug: string, detail = 'Raw backend detail'): ProblemDetails {
  return {
    type: `https://api.example.com/errors/${slug}`,
    title: 'Raw Title',
    status: 400,
    detail,
    instance: '/api/x',
    requestId: 'req-1',
  };
}

describe('ApiError message', () => {
  it.each(Object.entries(ERROR_MESSAGES))('uses the agreed message for "%s"', (slug, message) => {
    const p = problem(slug);
    expect(new ApiError(p, problemTypeSlug(p)).message).toBe(message);
  });

  it('falls back to the backend detail for slugs outside the list', () => {
    const p = problem('validation', 'El campo email es obligatorio');
    expect(new ApiError(p, problemTypeSlug(p)).message).toBe('El campo email es obligatorio');
  });

  it('falls back to the title when there is no detail', () => {
    const p = problem('some-unknown-type', '');
    expect(new ApiError(p, problemTypeSlug(p)).message).toBe('Raw Title');
  });
});

describe('toProblemDetails', () => {
  it('recognises the legacy shape (string type, numeric status) and returns it untouched', () => {
    const body = { type: 'https://x/errors/validation', status: 400, detail: 'd' };
    expect(toProblemDetails(body)).toBe(body);
  });

  it('recognises the common contract without a type and fills in the missing fields', () => {
    const result = toProblemDetails({
      status: 409,
      code: 'MARKET_OFFER_OUT_OF_STOCK',
      params: { offerId: 34 },
      detail: 'Sin stock',
    });
    expect(result).toMatchObject({
      type: 'about:blank',
      status: 409,
      code: 'MARKET_OFFER_OUT_OF_STOCK',
      params: { offerId: 34 },
      detail: 'Sin stock',
      title: '',
      errors: [],
    });
  });

  it('keeps the field errors of a validation body', () => {
    const result = toProblemDetails({
      status: 400,
      code: 'VALIDATION_ERROR',
      params: {},
      errors: [{ field: 'email', code: 'VALIDATION_REQUIRED', params: {} }],
    });
    expect(result?.errors).toEqual([{ field: 'email', code: 'VALIDATION_REQUIRED', params: {} }]);
  });

  it.each([
    ['a legacy service body with status and code but no params', { status: 409, code: 'CONFLICT' }],
    ['a body without status', { code: 'X', params: {} }],
    ['a body whose params is not an object', { status: 400, code: 'X', params: 'nope' }],
    ['a string', 'boom'],
    ['null', null],
  ])('does not recognise %s', (_label, body) => {
    expect(toProblemDetails(body)).toBeNull();
  });
});

describe('codeToSlug', () => {
  it.each([
    ['UNAUTHENTICATED', 'not-authenticated'],
    ['FORBIDDEN', 'access-denied'],
    ['VALIDATION_ERROR', 'validation'],
    ['SERVICE_UNAVAILABLE', 'service-unavailable'],
    ['RATE_LIMITED', 'too-many-attempts'],
    ['USERS_SESSION_CLOSED', 'session-closed'],
    ['USERS_PENDING_ACCOUNT', 'pending-account'],
    ['USERS_PASSWORD_CHANGE_REQUIRED', 'password-change-required'],
    ['USERS_ONBOARDING_PENDING', 'onboarding-pending'],
  ])('maps %s to %s', (code, slug) => {
    expect(codeToSlug(code)).toBe(slug);
  });

  it.each(['MARKET_OFFER_OUT_OF_STOCK', 'SOMETHING_NEW', '', null, undefined])(
    'has no legacy slug for %s',
    code => {
      expect(codeToSlug(code)).toBeNull();
    },
  );
});

describe('problemSlug', () => {
  const base = { title: '', status: 401, detail: '', instance: '', requestId: '' };

  it('keeps using the type while a service still sends a real one', () => {
    const p: ProblemDetails = {
      ...base,
      type: 'https://tpi.utn.frc/errors/session-closed',
      code: 'FORBIDDEN',
    };
    expect(problemSlug(p)).toBe('session-closed');
  });

  it('falls back to the code when the type is about:blank', () => {
    const p: ProblemDetails = { ...base, type: 'about:blank', code: 'USERS_SESSION_CLOSED' };
    expect(problemSlug(p)).toBe('session-closed');
  });

  it('is null when there is neither a usable type nor a known code', () => {
    const p: ProblemDetails = { ...base, type: 'about:blank', code: 'MARKET_OFFER_EXPIRED' };
    expect(problemSlug(p)).toBeNull();
  });
});

describe('ApiError contract fields', () => {
  it('exposes code, params and errors from the problem', () => {
    const p: ProblemDetails = {
      type: 'about:blank',
      title: '',
      status: 400,
      detail: 'x',
      instance: '',
      requestId: '',
      code: 'VALIDATION_ERROR',
      params: { max: 5 },
      errors: [{ field: 'name', code: 'VALIDATION_TOO_LONG', params: { max: 5 } }],
    };
    const error = new ApiError(p, problemSlug(p));
    expect(error.code).toBe('VALIDATION_ERROR');
    expect(error.params).toEqual({ max: 5 });
    expect(error.errors).toHaveLength(1);
  });

  it('defaults to null / empty for a service that has not migrated', () => {
    const p = problem('validation');
    const error = new ApiError(p, problemTypeSlug(p));
    expect(error.code).toBeNull();
    expect(error.params).toEqual({});
    expect(error.errors).toEqual([]);
  });
});

describe('errorMessageKey', () => {
  it('builds the i18n key that holds the agreed message', () => {
    expect(errorMessageKey('not-authenticated')).toBe('errors.byType.not-authenticated');
  });
});

describe('Spanish error dictionary', () => {
  const byType = (es as { errors: { byType: Record<string, string> } }).errors.byType;

  it('has exactly the agreed slugs', () => {
    expect(Object.keys(byType).sort()).toEqual(Object.keys(ERROR_MESSAGES).sort());
  });

  it('mirrors the agreed message of every slug', () => {
    for (const [slug, message] of Object.entries(ERROR_MESSAGES)) {
      expect(byType[slug]).toBe(message);
    }
  });
});

describe('translated agreed messages', () => {
  const byType: Record<string, string> = en.errors.byType;
  const english = new FakeI18nPort(
    Object.fromEntries(
      Object.entries(byType).map(([slug, text]) => [errorMessageKey(slug as ErrorTypeSlug), text]),
    ),
  );

  it('translates every agreed message to English', () => {
    expect(Object.keys(byType).sort()).toEqual(Object.keys(ERROR_MESSAGES).sort());
  });

  it('gives the agreed message in the active language', () => {
    expect(translatedAgreedMessage(english, 'access-denied')).toBe(byType['access-denied']);
  });

  it('gives nothing for a type without an agreed message or without the i18n layer', () => {
    expect(translatedAgreedMessage(english, 'validation')).toBeUndefined();
    expect(translatedAgreedMessage(null, 'access-denied')).toBeUndefined();
    expect(translatedAgreedMessage(new FakeI18nPort(), 'access-denied')).toBeUndefined();
  });

  it('uses the translated message the caller passes over the Spanish one', () => {
    const p = problem('access-denied');
    expect(new ApiError(p, 'access-denied', 'Translated').message).toBe('Translated');
  });
});
