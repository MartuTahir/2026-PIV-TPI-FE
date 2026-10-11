import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { AuthService } from '../../../../core/auth/auth.service';
import {
  ApiError,
  ErrorTypeSlug,
  ProblemDetails,
} from '../../../../core/models/problem-details.model';
import { TokenStoreService } from '../../../../core/services/token-store.service';
import { GitLinkService, GitProviderLinkView } from '../../data-access/git-link.service';
import { GithubLinkPageComponent } from './github-link-page.component';

function apiError(slug: ErrorTypeSlug): ApiError {
  const problem: ProblemDetails = {
    type: `https://example/${slug}`,
    title: slug,
    status: 400,
    detail: slug,
    instance: '/',
    requestId: 'r',
  };
  return new ApiError(problem, slug);
}

describe('GithubLinkPageComponent', () => {
  let fixture: ComponentFixture<GithubLinkPageComponent>;
  let host: HTMLElement;
  let navigate: ReturnType<typeof vi.fn>;
  let patchOnboardingClaims: ReturnType<typeof vi.fn>;
  let onboardingPending: boolean;
  let links: GitProviderLinkView[];

  function setup(): void {
    navigate = vi.fn().mockResolvedValue(true);
    patchOnboardingClaims = vi.fn();
    TestBed.configureTestingModule({
      imports: [GithubLinkPageComponent],
      providers: [
        { provide: Router, useValue: { navigateByUrl: navigate } },
        {
          provide: AuthService,
          useValue: {
            patchOnboarding: (): Observable<void> => of(undefined),
            patchOnboardingClaims,
            refresh: (): Observable<{ expiresIn: number }> => of({ expiresIn: 60 }),
          },
        },
        {
          provide: TokenStoreService,
          useValue: { onboardingPending: (): boolean => onboardingPending },
        },
        {
          provide: GitLinkService,
          useValue: {
            hasNotice: (): boolean => false,
            list: (): Observable<GitProviderLinkView[]> => of(links),
            takeNotice: (): null => null,
            start: vi.fn((): Observable<never> =>
              throwError(() => apiError('provider-not-supported')),
            ),
          },
        },
      ],
    });
    fixture = TestBed.createComponent(GithubLinkPageComponent);
    host = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  }

  function click(label: string): void {
    const button = Array.from(host.querySelectorAll('button')).find(
      item => item.textContent?.trim() === label,
    );
    button?.click();
    fixture.detectChanges();
  }

  function finishTour(): void {
    click('Siguiente');
    click('Continuar');
  }

  it('enters when the tour alone already closed onboarding', () => {
    onboardingPending = false;
    links = [];
    setup();
    finishTour();

    expect(navigate).toHaveBeenCalledWith('/dashboard');
    expect(host.textContent).not.toContain('Vinculá al menos un proveedor');
  });

  it('shows the provider step when a link is still required', () => {
    onboardingPending = true;
    links = [];
    setup();
    finishTour();

    expect(navigate).not.toHaveBeenCalled();
    expect(host.textContent).toContain('Vinculá al menos un proveedor');
  });

  it('does not skip the tour when a provider is already linked', () => {
    onboardingPending = true;
    links = [{ provider: 'GITHUB', username: 'ada', linkedAt: '2026-10-01T00:00:00Z' }];
    setup();

    expect(host.textContent).toContain('Tu identidad, un solo lugar');
    expect(host.textContent).not.toContain('Vinculá al menos un proveedor');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('shows the already linked provider inside the onboarding step and stays', () => {
    onboardingPending = true;
    links = [{ provider: 'GITHUB', username: 'ada', linkedAt: '2026-10-01T00:00:00Z' }];
    setup();
    finishTour();

    expect(host.textContent).toContain('Vinculada como ada');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('enters with the tour alone when both providers are unavailable', () => {
    onboardingPending = true;
    links = [];
    setup();
    finishTour();

    click('Vincular');
    const bitbucket = Array.from(host.querySelectorAll('button')).filter(
      item => item.textContent?.trim() === 'Vincular',
    );
    bitbucket[bitbucket.length - 1]?.click();
    fixture.detectChanges();

    expect(host.textContent).toContain('Los proveedores no están disponibles ahora');
    onboardingPending = false; // the fresh /me says the gate is closed
    click('Terminar e ingresar');

    expect(patchOnboardingClaims).not.toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith('/dashboard');
  });
});
