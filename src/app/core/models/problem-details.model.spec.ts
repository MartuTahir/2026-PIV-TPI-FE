import { describe, expect, it } from 'vitest';

import en from '../../../assets/i18n/en.json';
import es from '../../../assets/i18n/es.json';
import { FakeI18nPort, englishI18n, spanishI18n } from '../i18n/i18n-testing';
import {
  ApiError,
  codeToSlug,
  ERROR_MESSAGES,
  GENERIC_ERROR_MESSAGE,
  ErrorTypeSlug,
  ProblemDetails,
  errorCodeMessageKey,
  errorMessageKey,
  errorStatusMessageKey,
  resolveErrorMessage,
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

  it('hides the detail and the title of an error with neither a code nor an agreed type', () => {
    const p = problem('some-unknown-type', 'Raw backend detail');
    expect(new ApiError(p, problemTypeSlug(p)).message).toBe(
      'Ocurrió un error inesperado. Volvé a intentarlo en unos segundos.',
    );
  });

  // Known gap, documented in AGENTS.md: until the dictionary is loaded an error with a code falls
  // back to its detail rather than to a raw key. It is not a text meant to reach the person.
  it('keeps the detail of an error with a code only while no dictionary can translate it', () => {
    const p = toProblemDetails({
      status: 409,
      code: 'SOME_NEW_CODE',
      params: {},
      detail: 'Sin stock',
    });
    expect(new ApiError(p!, problemSlug(p)).message).toBe('Sin stock');
  });
});

describe('GENERIC_ERROR_MESSAGE', () => {
  it('mirrors the unexpected-error text of the Spanish dictionary', () => {
    expect(GENERIC_ERROR_MESSAGE).toBe(es.errors.unexpected);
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

describe('resolveErrorMessage', () => {
  const dictionary = {
    'errors.unexpected': 'Unexpected',
    'errors.byCode.NOTIFICATIONS_CHAT_RATE_LIMITED': 'Wait {{ retryAfterSeconds }} seconds',
    'errors.byCode.NOTIFICATIONS_CHAT_NOT_A_MEMBER': 'You are not a member of this chat',
    'errors.byType.access-denied': 'No permission',
    'errors.byStatus.403': 'Forbidden text',
    'errors.byStatus.5xx': 'Server text',
  };
  const i18n = new FakeI18nPort(dictionary);

  function contract(
    code: string,
    status: number,
    params: Record<string, unknown> = {},
  ): ProblemDetails {
    const body = toProblemDetails({
      status,
      code,
      params,
      detail: 'The caller is not a member of the channel.',
    });
    if (!body) throw new Error('not a problem body');
    return body;
  }

  it('builds the keys the dictionaries use', () => {
    expect(errorCodeMessageKey('A_B')).toBe('errors.byCode.A_B');
    expect(errorStatusMessageKey(404)).toBe('errors.byStatus.404');
    expect(errorStatusMessageKey(503)).toBe('errors.byStatus.5xx');
  });

  it('uses the text of the code and never the backend detail', () => {
    const p = contract('NOTIFICATIONS_CHAT_NOT_A_MEMBER', 403);
    expect(resolveErrorMessage(i18n, p, problemSlug(p))).toBe('You are not a member of this chat');
  });

  it('interpolates the params of the contract', () => {
    const p = contract('NOTIFICATIONS_CHAT_RATE_LIMITED', 429, { retryAfterSeconds: 7 });
    expect(resolveErrorMessage(i18n, p, problemSlug(p))).toBe('Wait 7 seconds');
  });

  it('falls back to the agreed text of the slug', () => {
    const p = contract('FORBIDDEN', 403);
    expect(resolveErrorMessage(i18n, p, problemSlug(p))).toBe('No permission');
  });

  it('falls back to the text of the status for a code without text', () => {
    const p = contract('SOME_NEW_CODE', 403);
    expect(resolveErrorMessage(i18n, p, problemSlug(p))).toBe('Forbidden text');
    const unavailable = contract('SOME_NEW_CODE', 502);
    expect(resolveErrorMessage(i18n, unavailable, problemSlug(unavailable))).toBe('Server text');
  });

  it('ends in the unexpected-error text when not even the status has one', () => {
    const p = contract('SOME_NEW_CODE', 409);
    expect(resolveErrorMessage(i18n, p, problemSlug(p))).toBe('Unexpected');
  });

  it('keeps the detail of field validation, which names the field', () => {
    const p = contract('VALIDATION_ERROR', 400);
    expect(resolveErrorMessage(i18n, p, problemSlug(p))).toBeUndefined();
    expect(new ApiError(p, problemSlug(p), undefined).message).toBe(p.detail);
  });

  it('gives a body without a code the text of its status, never its detail', () => {
    const legacy = { ...problem('some-unknown-type', 'Legacy detail'), status: 403 };
    expect(resolveErrorMessage(i18n, legacy, problemTypeSlug(legacy))).toBe('Forbidden text');
    const noStatusText = problem('some-unknown-type', 'Legacy detail');
    expect(resolveErrorMessage(i18n, noStatusText, problemTypeSlug(noStatusText))).toBe(
      'Unexpected',
    );
  });

  it('gives nothing without the i18n layer', () => {
    const p = contract('NOTIFICATIONS_CHAT_NOT_A_MEMBER', 403);
    expect(resolveErrorMessage(null, p, problemSlug(p))).toBeUndefined();
  });
});

const COMMUNITY_CODES = [
  'COMMUNITY_READ_ONLY',
  'COMMUNITY_SELF_VOTE',
  'COMMUNITY_ATTACHMENT_TOO_LARGE',
  'COMMUNITY_ATTACHMENT_TYPE_NOT_ALLOWED',
  'COMMUNITY_CHALLENGE_NOT_FOUND',
  'COMMUNITY_CHALLENGE_NOT_PUBLISHED',
  'COMMUNITY_RESOLUTION_NOT_ALLOWED_YET',
];

/** Accounting codes that reach a student; the ones only services call get the text of the status. */
const ACCOUNTING_STUDENT_CODES = [
  'ACCOUNTING_ACCOUNT_NOT_FOUND',
  'ACCOUNTING_ACCOUNT_PROVISIONING',
  'ACCOUNTING_ACCOUNT_INACTIVE',
  'ACCOUNTING_ACCOUNT_BUSY',
  'ACCOUNTING_LIFE_PARAMETERS_UNAVAILABLE',
];

const SANDBOX_CODES = [
  'SANDBOX_UNSUPPORTED_LANGUAGE',
  'SANDBOX_MISSING_IDEMPOTENCY_KEY',
  'SANDBOX_IDEMPOTENCY_CONFLICT',
  'SANDBOX_QUEUE_FULL',
  'SANDBOX_STUDENT_LIMIT_EXCEEDED',
  'SANDBOX_EXECUTION_NOT_FOUND',
  'SANDBOX_DRY_RUN_NOT_FOUND',
  'SANDBOX_EXECUTION_NOT_REGRADABLE',
  'SANDBOX_TOKEN_EXPIRED',
  'SANDBOX_INVALID_TOKEN',
  'SANDBOX_TOKEN_ALREADY_USED',
  'SANDBOX_UNKNOWN_KEY_ID',
  'SANDBOX_GRADING_JOB_NOT_FOUND',
  'SANDBOX_JOB_ALREADY_CLAIMED',
  'SANDBOX_JOB_NOT_SERVABLE',
  'SANDBOX_STALE_CLAIM',
  'SANDBOX_MANIFEST_UNAVAILABLE',
  'SANDBOX_STORED_CONFIG_UNREADABLE',
  'SANDBOX_RESULT_LENGTH_REQUIRED',
  'SANDBOX_RESULT_TOO_LARGE',
  'SANDBOX_RESULT_BODY_INCOMPLETE',
  'SANDBOX_RESULT_INVALID',
  'SANDBOX_RESULT_JOB_MISMATCH',
  'SANDBOX_PROFILE_NOT_FOUND',
  'SANDBOX_PROFILE_ALREADY_EXISTS',
  'SANDBOX_PROFILE_INVALID',
  'SANDBOX_PROFILE_IN_USE',
  'SANDBOX_INVALID_GRADING_CONFIG',
  'SANDBOX_PIPELINE_TARGET_NOT_FOUND',
  'SANDBOX_PIPELINE_TARGET_NAME_TAKEN',
  'SANDBOX_PIPELINE_TARGET_DEFAULT_PROTECTED',
  'SANDBOX_PIPELINE_TARGET_IN_USE',
  'SANDBOX_PIPELINE_TARGET_CONFLICT',
  'SANDBOX_PIPELINE_TARGET_INVALID',
  'SANDBOX_PIPELINE_TARGET_KIND_UNSUPPORTED',
  'SANDBOX_TARGET_ASSIGNMENT_LOCKED',
  'SANDBOX_TARGET_NOT_ASSIGNABLE',
  'SANDBOX_PIPELINE_TARGET_UNAVAILABLE',
  'SANDBOX_DRY_RUN_RATE_LIMITED',
  'SANDBOX_DRY_RUN_IN_PROGRESS',
];

describe('error code dictionary', () => {
  const codes = (dict: unknown): Record<string, string> =>
    (dict as { errors: { byCode: Record<string, string> } }).errors.byCode;
  const params = (text: string): string[] => [...text.matchAll(/{{\s*(\w+)\s*}}/g)].map(m => m[1]);

  it('uses upper snake case keys, as the backend sends the code', () => {
    for (const code of Object.keys(codes(es))) expect(code).toMatch(/^[A-Z][A-Z0-9_]+$/);
  });

  it('interpolates the same params in Spanish and English', () => {
    for (const [code, text] of Object.entries(codes(es))) {
      expect(params(codes(en)[code]).sort(), code).toEqual(params(text).sort());
    }
  });

  it('has a text for every business code the community service emits', () => {
    expect(Object.keys(codes(es))).toEqual(expect.arrayContaining(COMMUNITY_CODES));
    expect(Object.keys(codes(en))).toEqual(expect.arrayContaining(COMMUNITY_CODES));
  });

  it('has a text for the codes of the chat the user can hit when opening it', () => {
    expect(Object.keys(codes(es))).toEqual(
      expect.arrayContaining([
        'NOTIFICATIONS_CHAT_NOT_A_MEMBER',
        'NOTIFICATIONS_CHAT_CHANNEL_ACCESS_DENIED',
      ]),
    );
  });

  it('has a text for every code the sandbox service emits', () => {
    expect(Object.keys(codes(es))).toEqual(expect.arrayContaining(SANDBOX_CODES));
    expect(Object.keys(codes(en))).toEqual(expect.arrayContaining(SANDBOX_CODES));
  });

  it('has a text for the Accounting codes a student can hit, and none for the service-only ones', () => {
    const present = Object.keys(codes(es)).filter(code => code.startsWith('ACCOUNTING_'));
    expect(present.sort()).toEqual([...ACCOUNTING_STUDENT_CODES].sort());
    expect(
      Object.keys(codes(en))
        .filter(code => code.startsWith('ACCOUNTING_'))
        .sort(),
    ).toEqual(present);
  });
});

describe('Accounting errors through resolveErrorMessage', () => {
  const body = (
    code: string,
    status: number,
    params: Record<string, unknown> = {},
  ): ProblemDetails => {
    const problem = toProblemDetails({ status, code, params, detail: 'Raw backend detail' });
    if (!problem) throw new Error('not a problem body');
    return problem;
  };
  const resolve = (
    i18n: FakeI18nPort,
    code: string,
    status: number,
    params = {},
  ): string | undefined => {
    const problem = body(code, status, params);
    return resolveErrorMessage(i18n, problem, problemSlug(problem));
  };

  it('interpolates retryAfterSeconds when the account is busy, in both languages', () => {
    const code = 'ACCOUNTING_ACCOUNT_BUSY';
    expect(resolve(spanishI18n(), code, 503, { retryAfterSeconds: 2 })).toBe(
      'Tu cuenta está ocupada con otra operación y no se guardó ningún cambio. Probá de nuevo en 2 segundos.',
    );
    expect(resolve(englishI18n(), code, 503, { retryAfterSeconds: 2 })).toBe(
      'Your account is busy with another operation and nothing was saved. Try again in 2 seconds.',
    );
  });

  it('never shows the backend detail for a student-facing code', () => {
    for (const code of ACCOUNTING_STUDENT_CODES) {
      const text = resolve(spanishI18n(), code, 404, { retryAfterSeconds: 1 });
      expect(text, code).toBeDefined();
      expect(text, code).not.toContain('Raw backend detail');
      expect(text, code).not.toContain('{{');
    }
  });

  it('answers a service-only code with the text of its status, not a made-up message', () => {
    const i18n = spanishI18n();
    expect(resolve(i18n, 'ACCOUNTING_INSUFFICIENT_LIVES', 409)).toBe(i18n.t('errors.byStatus.409'));
  });
});
