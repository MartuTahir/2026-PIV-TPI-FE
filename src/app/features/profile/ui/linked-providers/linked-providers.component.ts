import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { catchError, of } from 'rxjs';
import { GenericButton, GenericCard, GenericModal, GenericSpinner } from '@2026-p4-fe/ui';

import { ApiError } from '../../../../core/models/problem-details.model';
import { ToastService } from '../../../../core/services/toast.service';
import {
  providerAccountTakenMessage,
  providerAlreadyLinkedMessage,
} from '../../../onboarding/data-access/git-link-errors';
import {
  GitLinkProvider,
  GitLinkReturn,
  GitLinkService,
  GitProviderLinkView,
} from '../../../onboarding/data-access/git-link.service';
import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { TPipe } from '../../../../core/i18n';

interface ProviderRow {
  id: GitLinkProvider;
  label: string;
}

const PROVIDERS: ProviderRow[] = [
  { id: 'GITHUB', label: 'GitHub' },
  { id: 'BITBUCKET', label: 'Bitbucket' },
];

/**
 * GitHub and Bitbucket rows for the profile and the onboarding step.
 * Both providers are always shown, in that order (DEC-BB-10).
 */
@Component({
  selector: 'app-linked-providers',
  standalone: true,
  imports: [
    OverlayFocusDirective,
    NgTemplateOutlet,
    GenericCard,
    GenericButton,
    GenericModal,
    GenericSpinner,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(window:pageshow)': 'onPageShow($event)' },
  templateUrl: './linked-providers.component.html',
  styleUrl: './linked-providers.component.css',
})
export class LinkedProvidersComponent {
  private readonly gitLinks = inject(GitLinkService);
  private readonly toast = inject(ToastService);

  /** Where the OAuth callback should come back. */
  readonly returnTo = input<GitLinkReturn>('profile');

  /** Profile keeps its own card. Onboarding draws the list inside the stepper. */
  readonly framed = input(true);

  /** At least one provider is already linked. */
  readonly linked = output<void>();

  /** That provider answered provider-not-supported. */
  readonly unavailable = output<GitLinkProvider>();

  protected readonly providers = PROVIDERS;
  protected readonly links = signal<GitProviderLinkView[] | null>(null);
  protected readonly busyProvider = signal<GitLinkProvider | null>(null);
  protected readonly confirmOpen = signal(false);
  protected readonly confirmProvider = signal<GitLinkProvider | null>(null);

  constructor() {
    const holdEntry = this.consumeNotice();
    this.reload(holdEntry);
  }

  protected usernameOf(provider: GitLinkProvider): string | null {
    return this.links()?.find(link => link.provider === provider)?.username ?? null;
  }

  protected link(provider: GitLinkProvider): void {
    if (this.busyProvider()) return;
    this.busyProvider.set(provider);
    this.gitLinks.start(provider).subscribe({
      next: res => {
        this.gitLinks.rememberReturn(this.returnTo());
        this.gitLinks.rememberProvider(provider);
        window.location.assign(res.authorizationUrl);
      },
      error: (error: unknown) => {
        this.busyProvider.set(null);
        if (error instanceof ApiError && error.slug === 'provider-not-supported') {
          this.unavailable.emit(provider);
        }
        this.toast.error(this.messageFor(provider, error));
      },
    });
  }

  /**
   * Coming back from the provider page with the browser's back button restores this page
   * from the back/forward cache with the busy flag still set, which leaves every button
   * disabled. A restored page gets its buttons back.
   */
  protected onPageShow(event: PageTransitionEvent): void {
    if (event.persisted) this.busyProvider.set(null);
  }

  protected askUnlink(provider: GitLinkProvider): void {
    if (this.busyProvider()) return;
    this.confirmProvider.set(provider);
    this.confirmOpen.set(true);
  }

  protected cancelUnlink(): void {
    this.confirmOpen.set(false);
    this.confirmProvider.set(null);
  }

  protected confirmUnlink(): void {
    const provider = this.confirmProvider();
    this.confirmOpen.set(false);
    this.confirmProvider.set(null);
    if (provider) this.unlink(provider);
  }

  protected confirmLabel(): string {
    return PROVIDERS.find(row => row.id === this.confirmProvider())?.label ?? 'el proveedor';
  }

  protected unlink(provider: GitLinkProvider): void {
    if (this.busyProvider()) return;
    this.busyProvider.set(provider);
    this.gitLinks.unlink(provider).subscribe({
      next: () => {
        this.busyProvider.set(null);
        this.reload();
      },
      error: (error: unknown) => {
        this.busyProvider.set(null);
        this.toast.error(this.messageFor(provider, error));
      },
    });
  }

  private reload(holdEntry = false): void {
    this.gitLinks
      .list()
      .pipe(catchError(() => of([] as GitProviderLinkView[])))
      .subscribe(links => {
        this.links.set(links);
        if (links.length > 0 && !holdEntry) this.linked.emit();
      });
  }

  /** Returns true when the notice is an error, so onboarding does not skip past it. */
  private consumeNotice(): boolean {
    const notice = this.gitLinks.takeNotice();
    if (!notice) return false;
    if (notice.kind === 'success') this.toast.success(notice.message);
    else this.toast.error(notice.message);
    return notice.kind === 'error';
  }

  private messageFor(provider: GitLinkProvider, error: unknown): string {
    const label = PROVIDERS.find(row => row.id === provider)?.label ?? provider;
    if (!(error instanceof ApiError)) return 'No pudimos completar la acción. Probá de nuevo.';
    if (error.slug === 'provider-not-supported') return `${label} no está disponible ahora.`;
    if (error.slug === 'provider-already-linked') return providerAlreadyLinkedMessage(label);
    if (error.slug === 'provider-account-taken') return providerAccountTakenMessage(label);
    return 'No pudimos completar la acción. Probá de nuevo.';
  }
}
