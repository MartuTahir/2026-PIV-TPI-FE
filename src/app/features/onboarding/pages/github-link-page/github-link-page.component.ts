import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { GenericButton, GenericSpinner, GenericTitle } from '@2026-p4-fe/ui';
import { AuthService } from '../../../../core/auth/auth.service';
import { I18nPort } from '../../../../core/i18n';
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

type Phase = 'checking' | 'entering' | 'tour' | 'link';

/**
 * Onboarding = tour + at least one provider link (DEC-BB-12).
 * The tour alone does not open the gate while a provider is available.
 */
@Component({
  selector: 'app-github-link-page',
  standalone: true,
  imports: [GenericButton, GenericSpinner, GenericTitle, LinkedProvidersComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './github-link-page.component.html',
  styleUrl: './github-link-page.component.css',
})
export class GithubLinkPageComponent {
  private readonly authService = inject(AuthService);
  private readonly gitLinks = inject(GitLinkService);
  private readonly tokenStore = inject(TokenStoreService);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nPort);

  protected readonly steps = TOUR_STEPS;
  /** Tour texts plus the provider step. */
  protected readonly progressDots = [0, 1, 2];
  protected readonly stepIndex = signal(0);
  protected readonly phase = signal<Phase>('checking');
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
    this.gitLinks.list().subscribe({
      next: links => {
        if (this.showingNotice) return;
        if (links.length > 0) this.enter();
        else this.phase.set('tour');
      },
      error: () => {
        if (!this.showingNotice) this.phase.set('tour');
      },
    });
  }

  protected loadingLabel(): string {
    this.i18n.lang();
    return this.phase() === 'entering'
      ? this.i18n.t('onboarding.entering')
      : this.i18n.t('onboarding.loading');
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

  /** Records the tour. Alone it never clears first_login while a provider is on. */
  private submitTour(): void {
    if (this.loading()) return;
    this.loading.set(true);
    this.errorMessage.set(null);
    this.authService.patchOnboarding({ tourOk: true }).subscribe({
      next: () => {
        this.authService.refresh().subscribe({
          next: () => {
            this.loading.set(false);
            // Both providers off: the tour alone already closed onboarding.
            if (this.tokenStore.onboardingPending()) this.phase.set('link');
            else this.enter();
          },
          error: () => {
            this.loading.set(false);
            this.phase.set('link');
          },
        });
      },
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

  /** With a link, or with both providers off, the tour is enough to enter. */
  enter(): void {
    if (this.entering) return;
    this.entering = true;
    this.phase.set('entering');
    this.authService.refresh().subscribe({
      next: () => this.finishOnboarding(),
      error: () => this.finishOnboarding(),
    });
  }

  /** Refresh writes claims from /me and would put the gate back if it ran last. */
  private finishOnboarding(): void {
    this.authService.patchOnboardingClaims();
    void this.router.navigateByUrl('/dashboard');
  }
}
