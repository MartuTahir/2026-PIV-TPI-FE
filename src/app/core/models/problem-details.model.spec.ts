import { describe, expect, it } from 'vitest';
import { ApiError, ERROR_MESSAGES, ProblemDetails, problemTypeSlug } from './problem-details.model';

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
