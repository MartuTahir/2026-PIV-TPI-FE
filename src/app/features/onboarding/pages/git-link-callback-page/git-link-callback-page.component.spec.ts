import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { AuthService } from '../../../../core/auth/auth.service';
import {
  ApiError,
  ErrorTypeSlug,
  ProblemDetails,
} from '../../../../core/models/problem-details.model';
import { TokenStoreService } from '../../../../core/services/token-store.service';
import { GitLinkNotice, GitLinkService } from '../../data-access/git-link.service';
import { GitLinkCallbackPageComponent } from './git-link-callback-page.component';

function apiError(slug: ErrorTypeSlug): ApiError {
  const problem: ProblemDetails = {
    type: `https://example/${slug}`,
    title: slug,
    status: 401,
    detail: slug,
    instance: '/',
    requestId: 'r',
  };
  return new ApiError(problem, slug);
}

describe('GitLinkCallbackPageComponent', () => {
  let navigate: ReturnType<typeof vi.fn>;
  let rememberNotice: ReturnType<typeof vi.fn>;
  let callback: ReturnType<typeof vi.fn>;

  function create(state = 'abc.BITBUCKET'): ComponentFixture<GitLinkCallbackPageComponent> {
    navigate = vi.fn().mockResolvedValue(true);
    rememberNotice = vi.fn();
    TestBed.configureTestingModule({
      imports: [GitLinkCallbackPageComponent],
      providers: [
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap({ code: 'c', state }) } },
        },
        { provide: Router, useValue: { navigateByUrl: navigate } },
        {
          provide: GitLinkService,
          useValue: {
            takeProvider: () => 'GITHUB',
            takeReturn: () => 'profile',
            callback,
            rememberNotice,
          },
        },
        {
          provide: AuthService,
          useValue: { patchOnboardingClaims: vi.fn(), refresh: () => of({}) },
        },
        { provide: TokenStoreService, useValue: { onboardingPending: () => false } },
      ],
    });
    return TestBed.createComponent(GitLinkCallbackPageComponent);
  }

  it('does not override the login redirect when the session already ended', () => {
    callback = vi.fn((): Observable<never> => throwError(() => apiError('session-closed')));
    create();

    expect(rememberNotice).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('stores the link error and returns to the profile', () => {
    callback = vi.fn((): Observable<never> => throwError(() => apiError('invalid-link-state')));
    create();

    expect(rememberNotice).toHaveBeenCalledWith({
      kind: 'error',
      message: 'La vinculación venció o ya se usó. Volvé a intentar.',
    } satisfies GitLinkNotice);
    expect(navigate).toHaveBeenCalledWith('/profile');
  });

  it('stores a success notice after linking Bitbucket from the profile', () => {
    callback = vi.fn((): Observable<{ provider: string; username: string }> =>
      of({ provider: 'BITBUCKET', username: 'ada' }),
    );
    create();

    expect(rememberNotice).toHaveBeenCalledWith({
      kind: 'success',
      message: 'Listo, vinculamos tu cuenta de Bitbucket.',
    } satisfies GitLinkNotice);
    expect(navigate).toHaveBeenCalledWith('/profile');
  });
});
