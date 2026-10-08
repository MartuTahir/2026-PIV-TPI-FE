import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { GenericButton, GenericTitle } from '@2026-p4-fe/ui';
import { AuthService } from '../../../../core/auth/auth.service';
import { ApiError } from '../../../../core/models/problem-details.model';
import { TokenStoreService } from '../../../../core/services/token-store.service';
import { GitLinkProvider, GitLinkService } from '../../data-access/git-link.service';
import { LinkedProvidersComponent } from '../../../profile/ui/linked-providers/linked-providers.component';

interface TourStep {
  icon: string;
  title: string;
  body: string;
}

const TOUR_STEPS: TourStep[] = [
  {
    icon: '🛡️',
    title: 'Tu identidad, un solo lugar',
    body: 'Iniciás sesión una vez y esa cuenta te sigue por toda la plataforma.',
  },
  {
    icon: '🔐',
    title: 'Doble verificación',
    body: 'Cada login pide un código que te llega por email, además de tu contraseña.',
  },
];

type Phase = 'tour' | 'link';

/**
 * Onboarding = tour + at least one provider link (DEC-BB-12).
 *
 * The backend clears first_login at the moment the second half lands and
 * `GET /me/git-links` already answers 200 while the gate is still pending, so
 * the provider step shows the linked state (and lets the person link another
 * account) instead of skipping ahead. Leaving is decided by a fresh `/me`, not
 * by an optimistic local patch.
 */
@Component({
  selector: 'app-github-link-page',
  standalone: true,
  imports: [GenericButton, GenericTitle, LinkedProvidersComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './github-link-page.component.html',
  styleUrl: './github-link-page.component.css',
})
export class GithubLinkPageComponent {
  private readonly authService = inject(AuthService);
  private readonly gitLinks = inject(GitLinkService);
  private readonly tokenStore = inject(TokenStoreService);
  private readonly router = inject(Router);

  protected readonly steps = TOUR_STEPS;
  /** Tour texts plus the provider step. */
  protected readonly progressDots = [0, 1, 2];
  protected readonly stepIndex = signal(0);
  protected readonly phase = signal<Phase>('tour');
  /** Both providers answered provider-not-supported: the tour alone lets in. */
  private readonly unavailableProviders = signal<GitLinkProvider[]>([]);
  protected readonly providersUnavailable = signal(false);

  protected readonly loading = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  private entering = false;
  /** An error came back from the provider. Stay on the list so it can be read. */
  private readonly showingNotice = this.gitLinks.hasNotice();

  constructor() {
    if (this.showingNotice) this.phase.set('link');
  }

  /** Zero-based step shown in the dots. Linking is the last one. */
  protected shownStep(): number {
    return this.phase() === 'link' ? this.progressDots.length - 1 : this.stepIndex();
  }

  next(): void {
    if (this.stepIndex() < this.steps.length - 1) {
      this.stepIndex.update(i => i + 1);
    } else {
      this.submitTour();
    }
  }

  /** Records the tour. The gate only opens once a provider is linked too. */
  private submitTour(): void {
    if (this.loading()) return;
    this.loading.set(true);
    this.errorMessage.set(null);
    this.authService.patchOnboarding({ tourOk: true }).subscribe({
      next: () => this.refreshThenLeave(),
      error: (error: unknown) => {
        this.loading.set(false);
        this.errorMessage.set(
          error instanceof ApiError && error.slug === 'validation'
            ? 'No pudimos registrar el tour. Probá de nuevo.'
            : 'No pudimos completar el onboarding. Probá de nuevo.',
        );
      },
    });
  }

  protected markUnavailable(provider: GitLinkProvider): void {
    const next = this.unavailableProviders().includes(provider)
      ? this.unavailableProviders()
      : [...this.unavailableProviders(), provider];
    this.unavailableProviders.set(next);
    this.providersUnavailable.set(next.includes('GITHUB') && next.includes('BITBUCKET'));
  }

  /** With both providers off, the backend closes the gate on the tour alone. */
  protected finishWithoutProviders(): void {
    if (this.entering) return;
    this.entering = true;
    this.authService.patchOnboardingClaims();
    void this.router.navigateByUrl('/dashboard');
  }

  /**
   * Refresh /me and leave for home only when the backend already cleared
   * first_login; otherwise stay on the provider step, which now shows whether
   * a provider is linked and allows linking another one.
   */
  private refreshThenLeave(): void {
    this.authService.refresh().subscribe({
      next: () => this.leaveIfComplete(),
      error: () => this.leaveIfComplete(),
    });
  }

  private leaveIfComplete(): void {
    this.loading.set(false);
    if (this.tokenStore.onboardingPending()) {
      this.entering = false;
      this.phase.set('link');
      return;
    }
    void this.router.navigateByUrl('/dashboard');
  }
}
