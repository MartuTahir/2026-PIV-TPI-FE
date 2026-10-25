import { describe, expect, it } from 'vitest';

import { API } from './api.config';

describe('Git link API paths', () => {
  it.each(['GITHUB', 'BITBUCKET', 'GITLAB', 'github'])(
    'preserves the provider identifier %s',
    provider => {
      expect(API.gitLinkStart(provider)).toBe(`/api/users/me/git-links/${provider}/start`);
      expect(API.gitLinkCallback(provider)).toBe(`/api/users/me/git-links/${provider}/callback`);
      expect(API.gitLinkByProvider(provider)).toBe(`/api/users/me/git-links/${provider}`);
    },
  );

  it.each([
    { provider: 'GIT/HUB?mode=link#section', encoded: 'GIT%2FHUB%3Fmode%3Dlink%23section' },
    { provider: 'BITBUCKET%2Fother', encoded: 'BITBUCKET%252Fother' },
    { provider: 'GIT LAB', encoded: 'GIT%20LAB' },
  ])('encodes $provider as one path segment', ({ provider, encoded }) => {
    expect(API.gitLinkStart(provider)).toBe(`/api/users/me/git-links/${encoded}/start`);
    expect(API.gitLinkCallback(provider)).toBe(`/api/users/me/git-links/${encoded}/callback`);
    expect(API.gitLinkByProvider(provider)).toBe(`/api/users/me/git-links/${encoded}`);
  });
});
