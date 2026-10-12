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

  it('shows named, locked progress steps and account highlights with a line icon', () => {
    onboardingPending = false;
    links = [];
    setup();

    const stepper = host.querySelector('generic-stepper');
    const stepButtons = stepper?.querySelectorAll('button');
    expect(stepper?.textContent).toContain('Tu cuenta');
    expect(stepper?.textContent).toContain('Seguridad');
    expect(stepper?.textContent).toContain('Repositorios');
    expect(stepper?.querySelector('[aria-current="step"]')).not.toBeNull();
    expect(Array.from(stepButtons ?? []).every(button => button.disabled)).toBe(true);
    expect(host.textContent).toContain('Paso 1 de 3');
    expect(host.querySelector('generic-icon')).not.toBeNull();
    expect(host.textContent).toContain('Resolvé desafíos');
    expect(host.textContent).toContain('roadmap');
    expect(host.textContent).toContain('ranking');
    expect(host.textContent).not.toMatch(/\p{Extended_Pictographic}/u);
  });

  it('shows security highlights on the second tour step', () => {
    onboardingPending = false;
    links = [];
    setup();

    const nextButton = Array.from(host.querySelectorAll('button')).find(
      item => item.textContent?.trim() === 'Siguiente',
    );
    nextButton?.click();
    fixture.detectChanges();

    expect(host.textContent).toContain('Paso 2 de 3');
    expect(host.textContent).toContain('Doble verificación');
    expect(host.textContent).toContain('código enviado por email');
  });

  it('explains both providers and the invitation email in the repository step', () => {
    onboardingPending = true;
    links = [];
    setup();
    finishTour();

    expect(host.textContent).toContain('Paso 3 de 3');
    expect(host.textContent).toContain('GitHub');
    expect(host.textContent).toContain('Bitbucket');
    expect(host.textContent).toContain('Con uno alcanza para ingresar');
    expect(host.textContent).toContain('más tarde desde tu perfil');
    expect(host.textContent).toContain('email de la invitación');
  });
});
