import { describe, expect, it } from 'vitest';

import en from '../../../assets/i18n/en.json';
import es from '../../../assets/i18n/es.json';
import { FakeI18nPort } from '../i18n/i18n-testing';
import {
  ApiError,
  ERROR_MESSAGES,
  ProblemDetails,
  problemTypeSlug,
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

describe('translated agreed messages', () => {
  const english = new FakeI18nPort(
    Object.fromEntries(
      Object.entries(en.apiErrors).map(([slug, text]) => [`apiErrors.${slug}`, text]),
    ),
  );

  it('keeps the Spanish dictionary equal to the Spanish fallback', () => {
    expect(es.apiErrors).toEqual(ERROR_MESSAGES);
  });

  it('translates every agreed message to English', () => {
    expect(Object.keys(en.apiErrors).sort()).toEqual(Object.keys(ERROR_MESSAGES).sort());
  });

  it('gives the agreed message in the active language', () => {
    expect(translatedAgreedMessage(english, 'access-denied')).toBe(en.apiErrors['access-denied']);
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
