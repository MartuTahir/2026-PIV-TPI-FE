import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { Observable, of } from 'rxjs';
import { vi } from 'vitest';

import { AuthService } from '../../../../core/auth/auth.service';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { TokenStoreService } from '../../../../core/services/token-store.service';
import { GitLinkService } from '../../data-access/git-link.service';
import { GithubLinkPageComponent } from './github-link-page.component';

describe('GithubLinkPageComponent', () => {
  let fixture: ComponentFixture<GithubLinkPageComponent>;
  let host: HTMLElement;
  let navigate: ReturnType<typeof vi.fn>;
  let onboardingPending: boolean;
  let links: { provider: string; username: string; linkedAt: string }[];

  function setup(): void {
    navigate = vi.fn().mockResolvedValue(true);
    TestBed.configureTestingModule({
      imports: [GithubLinkPageComponent],
      providers: [
        provideSpanishI18n(),
        { provide: Router, useValue: { navigateByUrl: navigate } },
        {
          provide: AuthService,
          useValue: {
            patchOnboarding: (): Observable<void> => of(undefined),
            patchOnboardingClaims: vi.fn(),
            refresh: (): Observable<{ expiresIn: number }> => of({ expiresIn: 60 }),
          },
        },
        {
          provide: TokenStoreService,
          useValue: { onboardingPending: () => onboardingPending },
        },
        {
          provide: GitLinkService,
          useValue: {
            hasNotice: () => false,
            list: () => of(links),
            takeNotice: () => null,
          },
        },
      ],
    });
    fixture = TestBed.createComponent(GithubLinkPageComponent);
    host = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  }

  function finishTour(): void {
    const click = (label: string): void => {
      const button = Array.from(host.querySelectorAll('button')).find(
        item => item.textContent?.trim() === label,
      );
      button?.click();
      fixture.detectChanges();
    };
    click('Siguiente');
    click('Continuar');
  }

  it('shows a loading state and enters when a provider is already linked', () => {
    onboardingPending = false;
    links = [{ provider: 'GITHUB', username: 'ana', linkedAt: '2026-10-10T00:00:00Z' }];
    setup();

    expect(host.querySelector('generic-spinner')).not.toBeNull();
    expect(host.textContent).toContain('Entrando al portal…');
    expect(host.textContent).not.toContain('¡Bienvenido!');
    expect(navigate).toHaveBeenCalledWith('/dashboard');
  });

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
});
