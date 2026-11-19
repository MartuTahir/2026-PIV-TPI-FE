import { describe, expect, it } from 'vitest';

import { HttpErrorResponse } from '@angular/common/http';

import { challengePublicationErrorKey } from './challenge-page-errors';
import { PublicationFreezeRejectedError } from './publication-freeze-rejected.error';

describe('PublicationFreezeRejectedError', () => {
  const refused = (body: unknown, status = 409) => new HttpErrorResponse({ status, error: body });

  it('reads a REJECTED freeze body and keeps its diagnostics', () => {
    const error = PublicationFreezeRejectedError.from(
      refused({ status: 'REJECTED', diagnostics: ['COMPOSITION_NOT_PUBLISHABLE', 3] }),
    );
    expect(error?.freezeStatus).toBe('REJECTED');
    expect(error?.diagnostics).toEqual(['COMPOSITION_NOT_PUBLISHABLE']);
  });

  it('reads a SUPERSEDED freeze body without diagnostics', () => {
    expect(
      PublicationFreezeRejectedError.from(refused({ status: 'SUPERSEDED' }))?.diagnostics,
    ).toEqual([]);
  });

  it('ignores any other failure', () => {
    expect(PublicationFreezeRejectedError.from(refused({ status: 'REJECTED' }, 500))).toBeNull();
    expect(PublicationFreezeRejectedError.from(refused({ status: 'CONFIRMED' }))).toBeNull();
    expect(PublicationFreezeRejectedError.from(refused(null))).toBeNull();
    expect(PublicationFreezeRejectedError.from(new Error('x'))).toBeNull();
  });

  it('is told apart from the generic invalid-state conflict', () => {
    const error = new PublicationFreezeRejectedError('REJECTED', []);
    expect(challengePublicationErrorKey(error)).toBe('teacherCatalog.publication.freezeRejected');
    expect(challengePublicationErrorKey(new HttpErrorResponse({ status: 409 }))).toBe(
      'teacherCatalog.publication.invalidState',
    );
  });
});

describe('challengePublicationErrorKey for a refused freeze', () => {
  it.each<[string, string]>([
    ['BASELINE_NOT_READY', 'teacherCatalog.publication.baselineNotReady'],
    ['COMPOSITION_NOT_PUBLISHABLE', 'teacherCatalog.publication.compositionNotPublishable'],
    ['SOMETHING_ELSE', 'teacherCatalog.publication.freezeRejected'],
  ])('maps the diagnostic %s', (code, key) => {
    expect(
      challengePublicationErrorKey(new PublicationFreezeRejectedError('REJECTED', [code])),
    ).toBe(key);
  });

  it('keeps the generic text without diagnostics', () => {
    expect(challengePublicationErrorKey(new PublicationFreezeRejectedError('REJECTED', []))).toBe(
      'teacherCatalog.publication.freezeRejected',
    );
  });
});
