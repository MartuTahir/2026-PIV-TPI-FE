import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';

import { GenericTitle } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../../core/i18n';
import { httpStatusOf } from '../../../../../../core/models/problem-details.model';
import { OrganizationContextService } from '../../../../../../core/organization/organization-context.service';
import { PermissionsService } from '../../../../../../core/services/permissions.service';
import { TokenStoreService } from '../../../../../../core/services/token-store.service';
import {
  OrganizationGitField,
  OrganizationGitIntegrationService,
} from '../../data-access/organization-git-integration.service';
import { OrganizationGitIntegrationPanelComponent } from '../../ui/organization-git-integration-panel/organization-git-integration-panel.component';

/** Backend callback results accepted by the screen; anything else maps to a generic failure. */
const CALLBACK_RESULTS: ReadonlyMap<string, string> = new Map([
  ['installation_completed', 'completed'],
  ['installation_cancelled', 'cancelled'],
  ['invalid_or_expired_state', 'expired'],
  ['installation_failed', 'failed'],
]);

/**
 * GitHub integration of the person's own organization (focal Backoffice screen). The organization
 * comes from the trusted session; the screen never asks for or sends an organization id.
 */
@Component({
  selector: 'app-organization-git-integration-page',
  standalone: true,
  imports: [GenericTitle, OrganizationGitIntegrationPanelComponent, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './organization-git-integration-page.component.html',
  styleUrl: './organization-git-integration-page.component.css',
})
export class OrganizationGitIntegrationPageComponent {
  private readonly organizationGit = inject(OrganizationGitIntegrationService);
  private readonly organizationContext = inject(OrganizationContextService);
  private readonly permissions = inject(PermissionsService);
  private readonly tokenStore = inject(TokenStoreService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  private readonly resource = this.organizationGit.integrationResource();
  private readonly linking = signal(false);
  private readonly error = signal('');
  private readonly result = signal('');

  private readonly isReadOnly = computed(() => !this.permissions.can('manageOrganizationGit'));

  protected readonly field = computed<OrganizationGitField>(() => {
    const sessionOrganizationId = this.tokenStore.organizationId();
    const value = this.resource.hasValue() ? this.resource.value() : undefined;
    // Never show the installation of another tenant, even while its replacement loads.
    const current = value?.organizationId === sessionOrganizationId ? value : undefined;
    const failed = !!this.resource.error() && httpStatusOf(this.resource.error()) !== 404;
    const state =
      current?.status === 'ACTIVE' ? (current.enabled ? 'linked' : 'disabled') : 'attention';
    return {
      loading: this.resource.isLoading(),
      failed,
      organization: current?.organization?.trim() ?? '',
      state,
      linking: this.linking(),
      disabled: this.isReadOnly() || this.linking() || this.resource.isLoading() || failed,
      message: this.error(),
      // A callback query is feedback only; the GET remains the source of linked state.
      result: this.result(),
    };
  });

  constructor() {
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      const result = params.get('result');
      if (!result) return;
      const key = CALLBACK_RESULTS.get(result) ?? 'failed';
      this.result.set(`admin.organizationGit.results.${key}`);
      this.resource.reload();
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { result: null },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    });

    // Another organization means another installation: drop the feedback of A at once. The
    // resource itself re-reads because it tracks the session organization. The first run only
    // records the current slug, so it never eats the callback result read on construction.
    let lastIdentity: string | null | undefined;
    effect(() => {
      const identity = this.identity();
      if (lastIdentity === undefined) {
        lastIdentity = identity;
        return;
      }
      if (identity === lastIdentity || identity === null) return;
      lastIdentity = identity;
      untracked(() => {
        this.linking.set(false);
        this.error.set('');
        this.result.set('');
      });
    });
  }

  protected retry(): void {
    this.resource.reload();
  }

  protected link(): void {
    if (this.field().disabled) return;
    const returnPath = this.returnPath();
    if (!returnPath) {
      this.error.set('admin.organizationGit.startError');
      return;
    }
    const startedFor = this.identity();
    this.linking.set(true);
    this.error.set('');
    this.result.set('');
    this.organizationGit
      .startInstallation(returnPath)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: response => {
          this.linking.set(false);
          // A flow started in organization A must not be continued from B.
          if (this.identity() !== startedFor || this.isReadOnly()) return;
          try {
            const url = new URL(response.authorizationUrl);
            if (
              url.protocol !== 'https:' ||
              !['github.com', 'www.github.com'].includes(url.hostname) ||
              url.username ||
              url.password
            ) {
              throw new Error('Invalid authorization URL');
            }
            this.redirectToGithub(url.href);
          } catch {
            this.error.set('admin.organizationGit.startError');
          }
        },
        error: (error: unknown) => {
          this.linking.set(false);
          if (this.identity() !== startedFor) return;
          this.error.set(
            httpStatusOf(error) === 403
              ? 'admin.organizationGit.forbidden'
              : 'admin.organizationGit.startError',
          );
        },
      });
  }

  /** Organization of the current URL and session; a change means a different installation. */
  private identity(): string | null {
    const slug = this.organizationContext.slug();
    const organizationId = this.tokenStore.organizationId();
    return slug && organizationId ? `${slug}:${organizationId}` : null;
  }

  /** Relative focal path of this session, persisted by Backoffice with the installation flow. */
  private returnPath(): string | null {
    const slug = this.organizationContext.slug();
    return slug ? `/o/${encodeURIComponent(slug)}/admin/git-integration` : null;
  }

  /** Same-tab installation; Backoffice owns the callback and its configured return URL. */
  redirectToGithub(url: string): void {
    window.location.assign(url);
  }
}
