import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { NgTemplateOutlet } from '@angular/common';
import { Router } from '@angular/router';
import {
  GenericButton,
  GenericCallout,
  GenericIcon,
  GenericSpinner,
  GenericStepper,
  GenericTitle,
  type GenericIconName,
  type GenericStep,
} from '@2026-p4-fe/ui';
import { AuthService } from '../../../../core/auth/auth.service';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { ApiError } from '../../../../core/models/problem-details.model';
import { TokenStoreService } from '../../../../core/services/token-store.service';
import { GitLinkProvider, GitLinkService } from '../../data-access/git-link.service';
import { LinkedProvidersPanelComponent } from '../../../profile/pages/linked-providers-panel/linked-providers-panel.component';

interface TourStep {
  id: string;
  icon: GenericIconName;
  titleKey: string;
  bodyKey: string;
  highlightKeys: readonly string[];
}

const ALL_PROVIDERS: readonly GitLinkProvider[] = ['GITHUB', 'BITBUCKET', 'GITLAB'];

const TOUR_STEPS: TourStep[] = [
  {
    id: 'account',
    icon: 'user',
    titleKey: 'onboarding.steps.account.title',
    bodyKey: 'onboarding.steps.account.body',
    highlightKeys: [
      'onboarding.steps.account.highlights.challenges',
      'onboarding.steps.account.highlights.roadmap',
      'onboarding.steps.account.highlights.explore',
    ],
  },
  {
    id: 'security',
    icon: 'lock',
    titleKey: 'onboarding.steps.security.title',
    bodyKey: 'onboarding.steps.security.body',
    highlightKeys: [
      'onboarding.steps.security.highlights.password',
      'onboarding.steps.security.highlights.emailCode',
      'onboarding.steps.security.highlights.notifications',
    ],
  },
];

/** Last step of the flow: provider linking. Shown after the tour steps. */
const REPOSITORIES_STEP: TourStep = {
  id: 'repositories',
  icon: 'link',
  titleKey: 'onboarding.steps.repositories.title',
  bodyKey: 'onboarding.steps.repositories.body',
  highlightKeys: [
    'onboarding.steps.repositories.highlights.providers',
    'onboarding.steps.repositories.highlights.oneIsEnough',
    'onboarding.steps.repositories.highlights.invitationEmail',
  ],
};

type Phase = 'checking' | 'entering' | 'tour' | 'link';

/**
 * Onboarding = tour + at least one provider link (DEC-BB-12).
 * The tour alone does not open the gate while a provider is available.
 * When the admin switch makes linking optional, onboarding is the tour alone.
 */
@Component({
  selector: 'app-github-link-page',
  standalone: true,
  imports: [
    GenericButton,
    GenericCallout,
    GenericIcon,
    GenericSpinner,
    GenericStepper,
    GenericTitle,
    LinkedProvidersPanelComponent,
    NgTemplateOutlet,
    TPipe,
  ],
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
  protected readonly repositoriesStep = REPOSITORIES_STEP;
  protected readonly stepIndex = signal(0);
  protected readonly phase = signal<Phase>('checking');
  /** Every provider answered provider-not-supported: the tour alone lets in. */
  private readonly unavailableProviders = signal<GitLinkProvider[]>([]);
  protected readonly providersUnavailable = signal(false);

  protected readonly loading = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  /** Follows the claims: a refresh after the tour brings any change an ADMIN made meanwhile. */
  private readonly linkRequired = this.tokenStore.gitLinkRequired;
  private entering = false;
  /** An error came back from the provider. Stay on the list so it can be read. */
  private readonly showingNotice = this.gitLinks.hasNotice();

  /**
   * Whether to look for an existing link on arrival. Decided once: a later claim change must not
   * read the links again. With a notice the answer would be ignored (the providers list reads the
   * links itself), and without the policy there is nothing to check.
   */
  private readonly checksLinksOnArrival = this.linkRequired() && !this.showingNotice;
  private readonly existingLinks = rxResource({
    params: () => (this.checksLinksOnArrival ? true : undefined),
    stream: () => this.gitLinks.list(),
  });

  private readonly routeByExistingLinks = effect(() => {
    if (!this.checksLinksOnArrival) return;
    const status = this.existingLinks.status();
    if (status !== 'resolved' && status !== 'error') return;
    const hasLink = status === 'resolved' && (this.existingLinks.value()?.length ?? 0) > 0;
    untracked(() => {
      if (this.phase() !== 'checking') return;
      if (hasLink) this.enter();
      else this.phase.set('tour');
    });
  });

  constructor() {
    if (!this.linkRequired()) {
      this.phase.set('tour');
      return;
    }
    // With a notice the providers list reads the links itself and the person stays on it.
    if (this.showingNotice) this.phase.set('link');
  }

  protected loadingLabel(): string {
    this.i18n.lang();
    return this.phase() === 'entering'
      ? this.i18n.t('onboarding.entering')
      : this.i18n.t('onboarding.loading');
  }

  /** Zero-based step shown by the visual-only stepper. Linking is the last one. */
  protected shownStep(): number {
    return this.phase() === 'link' ? this.progressSteps().length - 1 : this.stepIndex();
  }

  protected readonly progressSteps = computed<GenericStep[]>(() => {
    this.i18n.lang();
    const shown = this.linkRequired() ? [...TOUR_STEPS, REPOSITORIES_STEP] : TOUR_STEPS;
    return shown.map(step => ({
      id: step.id,
      label: this.i18n.t(`onboarding.stepper.${step.id}`),
      locked: true,
    }));
  });

  next(): void {
    if (this.stepIndex() < this.steps.length - 1) {
      this.stepIndex.update(i => i + 1);
    } else {
      this.submitTour();
    }
  }

  /** One step back: from the provider list to the last tour step, or to the previous tour step. */
  back(): void {
    this.errorMessage.set(null);
    if (this.phase() === 'link') {
      this.phase.set('tour');
      this.stepIndex.set(this.steps.length - 1);
    } else if (this.stepIndex() > 0) {
      this.stepIndex.update(i => i - 1);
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
            if (this.linkRequired()) {
              this.phase.set('link');
              return;
            }
            // Without a confirmed first_login=false the gate stays: the button retries.
            this.errorMessage.set(this.i18n.t('onboarding.errors.confirm'));
          },
        });
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.errorMessage.set(
          error instanceof ApiError && error.slug === 'validation'
            ? this.i18n.t('onboarding.errors.tour')
            : this.i18n.t('onboarding.errors.complete'),
        );
      },
    });
  }

  protected markUnavailable(provider: GitLinkProvider): void {
    const next = this.unavailableProviders().includes(provider)
      ? this.unavailableProviders()
      : [...this.unavailableProviders(), provider];
    this.unavailableProviders.set(next);
    this.providersUnavailable.set(ALL_PROVIDERS.every(item => next.includes(item)));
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
