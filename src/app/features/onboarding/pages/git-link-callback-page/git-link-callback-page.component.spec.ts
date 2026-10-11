import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { defer, Observable, of, throwError } from 'rxjs';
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

function apiError(slug: ErrorTypeSlug, extra: Record<string, unknown> = {}): ApiError {
  const problem = {
    type: `https://example/${slug}`,
    title: slug,
    status: 409,
    detail: slug,
    instance: '/',
    requestId: 'r',
    ...extra,
  } as ProblemDetails;
  return new ApiError(problem, slug);
}

describe('GitLinkCallbackPageComponent', () => {
  let navigate: ReturnType<typeof vi.fn>;
  let rememberNotice: ReturnType<typeof vi.fn>;
  let rememberReturn: ReturnType<typeof vi.fn>;
  let rememberProvider: ReturnType<typeof vi.fn>;
  let start: ReturnType<typeof vi.fn>;
  let callback: ReturnType<typeof vi.fn>;
  let onboardingPending = false;
  let refresh: () => Observable<{ expiresIn: number }>;
  let returnTo: 'onboarding' | 'profile' = 'profile';

  beforeEach(() => {
    refresh = (): Observable<{ expiresIn: number }> => of({ expiresIn: 60 });
    returnTo = 'profile';
    onboardingPending = false;
  });

  function create(state = 'abc.BITBUCKET'): ComponentFixture<GitLinkCallbackPageComponent> {
    navigate = vi.fn().mockResolvedValue(true);
    rememberNotice = vi.fn();
    rememberReturn = vi.fn();
    rememberProvider = vi.fn();
    start = vi.fn();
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
            takeProvider: (): string => 'GITHUB',
            takeReturn: (): 'onboarding' | 'profile' => returnTo,
            callback,
            rememberNotice,
            rememberReturn,
            rememberProvider,
            start,
          },
        },
        {
          provide: AuthService,
          useValue: { refresh: (): Observable<{ expiresIn: number }> => refresh() },
        },
        {
          provide: TokenStoreService,
          useValue: { onboardingPending: (): boolean => onboardingPending },
        },
      ],
    });
    return TestBed.createComponent(GitLinkCallbackPageComponent);
  }

  function buttonByText(host: HTMLElement, text: string): HTMLButtonElement | undefined {
    return Array.from(host.querySelectorAll('button')).find(button =>
      button.textContent?.includes(text),
    );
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

  it('stores the U8 copy when the GitHub account is already used by another account', () => {
    callback = vi.fn((): Observable<never> => throwError(() => apiError('provider-account-taken')));
    create('abc.GITHUB');

    expect(rememberNotice).toHaveBeenCalledWith({
      kind: 'error',
      message: 'Este GitHub ya está usado por otra cuenta.',
    } satisfies GitLinkNotice);
    expect(navigate).toHaveBeenCalledWith('/profile');
  });

  it('stores the copy when this account already has that provider linked', () => {
    callback = vi.fn((): Observable<never> =>
      throwError(() => apiError('provider-already-linked')),
    );
    create('abc.GITHUB');

    expect(rememberNotice).toHaveBeenCalledWith({
      kind: 'error',
      message: 'Ya tenés una cuenta de GitHub vinculada a esta cuenta.',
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

  it('retries a failed refresh once before leaving the onboarding link step', () => {
    vi.useFakeTimers();
    try {
      returnTo = 'onboarding';
      onboardingPending = false;
      let calls = 0;
      refresh = (): Observable<{ expiresIn: number }> =>
        defer(() =>
          ++calls === 1 ? throwError(() => new Error('offline')) : of({ expiresIn: 60 }),
        );
      create();
      expect(navigate).not.toHaveBeenCalled();

      vi.advanceTimersByTime(1000);

      expect(calls).toBe(2);
      expect(navigate).toHaveBeenCalledWith('/dashboard');
    } finally {
      vi.useRealTimers();
    }
  });

  it('goes home after an onboarding link when the backend already closed it', () => {
    onboardingPending = false;
    returnTo = 'onboarding';
    callback = vi.fn((): Observable<{ provider: string; username: string }> =>
      of({ provider: 'GITHUB', username: 'ada' }),
    );
    create('abc.GITHUB');

    expect(navigate).toHaveBeenCalledWith('/dashboard');
    expect(rememberNotice).not.toHaveBeenCalled();
  });

  it('returns to the onboarding step when the tour is still pending', () => {
    onboardingPending = true;
    returnTo = 'onboarding';
    callback = vi.fn((): Observable<{ provider: string; username: string }> =>
      of({ provider: 'GITHUB', username: 'ada' }),
    );
    create('abc.GITHUB');

    expect(navigate).toHaveBeenCalledWith('/onboarding');
  });

  it('shows the mismatch message with the masked emails and a retry button', () => {
    callback = vi.fn((): Observable<never> =>
      throwError(() =>
        apiError('github-email-mismatch', {
          provider: 'GITHUB',
          providerUsername: 'ada',
          providerEmail: 'a***@gmail.com',
          accountEmail: 'a***@frc.utn.edu.ar',
        }),
      ),
    );
    const fixture = create('abc.GITHUB');
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;

    expect(host.textContent).toContain('El GitHub @ada tiene el mail a***@gmail.com');
    expect(host.textContent).toContain('pero tu cuenta usa a***@frc.utn.edu.ar');
    expect(host.textContent).toContain(
      'Cambiá el mail principal verificado de tu GitHub (o usá otra cuenta de GitHub) y reintentá',
    );
    expect(buttonByText(host, 'Reintentar')).toBeDefined();
    expect(rememberNotice).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('falls back to the generic mismatch message when the extensions are missing', () => {
    callback = vi.fn((): Observable<never> => throwError(() => apiError('github-email-mismatch')));
    const fixture = create('abc.GITHUB');
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;

    expect(host.textContent).toContain('El mail de tu GitHub no coincide con el de tu cuenta');
    expect(buttonByText(host, 'Reintentar')).toBeDefined();
  });

  it('restarts the OAuth flow with a fresh code when retrying', () => {
    callback = vi.fn((): Observable<never> =>
      throwError(() =>
        apiError('github-email-mismatch', {
          provider: 'GITHUB',
          providerUsername: 'ada',
          providerEmail: 'a***@gmail.com',
          accountEmail: 'a***@frc.utn.edu.ar',
        }),
      ),
    );
    const fixture = create('abc.GITHUB');
    start.mockReturnValue(of({ authorizationUrl: 'https://github.com/login/oauth/authorize?x=2' }));
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const redirect = vi
      .spyOn(
        fixture.componentInstance as unknown as { redirectTo(url: string): void },
        'redirectTo',
      )
      .mockImplementation(() => undefined);

    buttonByText(host, 'Reintentar')?.click();
    fixture.detectChanges();

    expect(start).toHaveBeenCalledWith('GITHUB');
    expect(rememberReturn).toHaveBeenCalledWith('profile');
    expect(rememberProvider).toHaveBeenCalledWith('GITHUB');
    expect(redirect).toHaveBeenCalledWith('https://github.com/login/oauth/authorize?x=2');
  });
});
