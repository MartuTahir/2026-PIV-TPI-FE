import { describe, expect, it } from 'vitest';

import { ApiError, ProblemDetails } from '../../../core/models/problem-details.model';
import { allowedDomainsOf } from './invitation-errors';

function notWhitelisted(params?: Record<string, unknown>): ApiError {
  const problem: ProblemDetails = {
    type: 'https://tpi.utn.edu.ar/errors/email-not-whitelisted',
    title: 'E-mail not whitelisted',
    status: 403,
    detail: 'Registration accepts only institutional e-mails (frc.utn.edu.ar, gmail.com).',
    instance: '',
    requestId: 'req-1',
    ...(params ? { params } : {}),
  };
  return new ApiError(problem, 'email-not-whitelisted');
}

describe('allowedDomainsOf', () => {
  it('reads the domains the backend would have accepted', () => {
    const error = notWhitelisted({ allowedDomains: ['frc.utn.edu.ar', 'gmail.com'] });
    expect(allowedDomainsOf(error)).toEqual(['frc.utn.edu.ar', 'gmail.com']);
  });

  it('answers no domains when the error carries none', () => {
    expect(allowedDomainsOf(notWhitelisted())).toEqual([]);
    expect(allowedDomainsOf(notWhitelisted({ allowedDomains: [] }))).toEqual([]);
  });

  it('ignores a list that is not made of text', () => {
    expect(allowedDomainsOf(notWhitelisted({ allowedDomains: 'gmail.com' }))).toEqual([]);
    expect(allowedDomainsOf(notWhitelisted({ allowedDomains: ['gmail.com', 3] }))).toEqual([]);
  });

  it('only applies to email-not-whitelisted', () => {
    const other = new ApiError(
      { ...notWhitelisted({ allowedDomains: ['gmail.com'] }).problem, type: 'x/duplicate-legajo' },
      'duplicate-legajo',
    );
    expect(allowedDomainsOf(other)).toEqual([]);
    expect(allowedDomainsOf(new Error('boom'))).toEqual([]);
  });
});
