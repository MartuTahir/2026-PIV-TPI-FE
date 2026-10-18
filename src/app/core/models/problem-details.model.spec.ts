import { describe, expect, it } from 'vitest';

import es from '../../../assets/i18n/es.json';

import {
  ApiError,
  ERROR_MESSAGES,
  ProblemDetails,
  errorMessageKey,
  problemTypeSlug,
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
