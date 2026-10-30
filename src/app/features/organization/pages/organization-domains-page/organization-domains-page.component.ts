import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericConfirmModal,
  GenericEmptyState,
  GenericSkeleton,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { resetOnOrganizationScopeChange } from '../../../../core/organization/organization-scope-reset';
import { ApiError } from '../../../../core/models/problem-details.model';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { AllowedDomainListComponent } from '../../ui/allowed-domain-list/allowed-domain-list.component';
import {
  OrganizationEmailDomainsImpact,
  parseAllowedEmailDomains,
} from '../../data-access/organization-domains.models';
import { OrganizationDomainsService } from '../../data-access/organization-domains.service';

interface DomainFieldIssue {
  readonly field: string;
  readonly code: string;
}

function domainFieldIssues(error: unknown): DomainFieldIssue[] {
  let body: unknown = null;
  if (error instanceof ApiError) body = error.problem;
  else if (error instanceof HttpErrorResponse) body = error.error;

  const items = (body as { errors?: unknown } | null)?.errors;
  if (!Array.isArray(items)) return [];

  return items.flatMap((item: unknown) => {
    if (typeof item !== 'object' || item === null) return [];
    const issue = item as { field?: unknown; code?: unknown };
    if (typeof issue.field !== 'string') return [];
    return [
      {
        field: issue.field
          .replace(/\[\d*\]/g, '')
          .replace(/[_-]/g, '')
          .toLowerCase(),
        code: typeof issue.code === 'string' ? issue.code : 'invalid',
      },
    ];
  });
}

/**
 * Edits the active organization's email-domain policy (saved in the Backoffice; an empty list
 * means no restriction) and previews its impact.
 */
@Component({
  selector: 'app-organization-domains-page',
  standalone: true,
  imports: [
    AllowedDomainListComponent,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericEmptyState,
    GenericConfirmModal,
    GenericSkeleton,
    GenericTextarea,
    TPipe,
  ],
  templateUrl: './organization-domains-page.component.html',
  styleUrl: './organization-domains-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrganizationDomainsPageComponent {
  private readonly i18n = inject(I18nPort);
  private readonly permissions = inject(PermissionsService);
  private readonly domainsService = inject(OrganizationDomainsService);

  protected readonly canRead = computed(() => this.permissions.can('readOrganizationEmailDomains'));
  protected readonly canWrite = computed(() =>
    this.permissions.can('manageOrganizationEmailDomains'),
  );
  protected readonly organizationDomains = this.domainsService.currentOrganization();

  readonly domainInput = signal('');
  readonly domainDraft = signal<readonly string[] | null>(null);
  readonly domainFieldErrorKey = signal<string | null>(null);
  readonly mutationErrorKey = signal<string | null>(null);
  readonly impactErrorKey = signal<string | null>(null);
  readonly impact = signal<OrganizationEmailDomainsImpact | null>(null);
  readonly impactDomains = signal<readonly string[] | null>(null);
  readonly impactLoading = signal(false);
  readonly saving = signal(false);
  readonly impactConfirmationOpen = signal(false);

  /** Another organization or account: the typed domains and the preview of the previous one go. */
  private readonly dropPreviousScope = resetOnOrganizationScopeChange(() => {
    this.domainInput.set('');
    this.domainDraft.set(null);
    this.domainFieldErrorKey.set(null);
    this.mutationErrorKey.set(null);
    this.impactErrorKey.set(null);
    this.impact.set(null);
    this.impactDomains.set(null);
    this.impactLoading.set(false);
    this.saving.set(false);
    this.impactConfirmationOpen.set(false);
  });

  protected readonly domains = computed(
    () => this.domainDraft() ?? this.organizationDomains.value()?.allowedEmailDomains ?? [],
  );
  protected readonly hasChanges = computed(() => {
    const initial = this.organizationDomains.value()?.allowedEmailDomains ?? [];
    return initial.join('\n') !== this.domains().join('\n');
  });
  protected readonly impactIsCurrent = computed(() => {
    const previous = this.impactDomains();
    return previous !== null && previous.join('\n') === this.domains().join('\n');
  });
  protected readonly domainFieldError = computed(() => {
    const key = this.domainFieldErrorKey();
    return key ? this.i18n.t(key) : '';
  });
  protected readonly mutationError = computed(() => {
    const key = this.mutationErrorKey();
    return key ? this.i18n.t(key) : '';
  });
  protected readonly impactError = computed(() => {
    const key = this.impactErrorKey();
    return key ? this.i18n.t(key) : '';
  });
  protected readonly otherOrganizationUsage = computed(() =>
    Object.entries(this.impact()?.domainsInUseElsewhere ?? {})
      .filter(([, count]) => Number.isFinite(count) && count > 0)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([domain, count]) => ({ domain, count })),
  );

  protected retry(): void {
    this.organizationDomains.reload();
  }

  protected errorDescription(): string {
    return this.i18n.t('organization.domains.errorDescription');
  }

  protected addDomains(): void {
    const parsed = parseAllowedEmailDomains(this.domainInput());
    if (parsed.invalid.length > 0) {
      this.domainFieldErrorKey.set('organization.domains.errors.invalid');
      return;
    }
    if (parsed.domains.length === 0) {
      this.domainFieldErrorKey.set('organization.domains.errors.required');
      return;
    }

    const next = [...new Set([...this.domains(), ...parsed.domains])];
    this.domainInput.set('');
    this.domainFieldErrorKey.set(null);
    this.mutationErrorKey.set(null);
    this.setDraft(next);
  }

  protected removeDomain(domain: string): void {
    if (!this.canWrite() || this.saving()) return;
    this.setDraft(this.domains().filter(current => current !== domain));
  }

  protected previewImpact(): void {
    if (!this.canWrite() || this.impactLoading() || this.saving()) return;
    this.impactLoading.set(true);
    this.impactErrorKey.set(null);
    this.domainsService.previewCurrentOrganization(this.domains()).subscribe({
      next: impact => {
        this.impact.set(impact);
        this.impactDomains.set([...this.domains()]);
        this.impactLoading.set(false);
      },
      error: () => {
        this.impactLoading.set(false);
        this.impactErrorKey.set('organization.domains.impactError');
      },
    });
  }

  protected saveDomains(): void {
    if (
      !this.canWrite() ||
      !this.hasChanges() ||
      !this.impactIsCurrent() ||
      this.saving() ||
      this.impactLoading()
    )
      return;
    this.mutationErrorKey.set(null);
    this.domainFieldErrorKey.set(null);
    this.continueAfterImpact(this.impact());
  }

  protected confirmSave(): void {
    if (!this.canWrite() || this.saving()) return;
    this.impactConfirmationOpen.set(false);
    this.commitDomains();
  }

  private continueAfterImpact(impact: OrganizationEmailDomainsImpact | null): void {
    if ((impact?.accountsOutside ?? 0) > 0) this.impactConfirmationOpen.set(true);
    else this.commitDomains();
  }

  private commitDomains(): void {
    const domains = [...this.domains()];
    this.saving.set(true);
    this.mutationErrorKey.set(null);
    this.domainsService.updateCurrentOrganization(domains).subscribe({
      next: () => {
        this.saving.set(false);
        this.domainDraft.set(domains);
        this.impact.set(null);
        this.impactDomains.set(null);
        this.organizationDomains.reload();
      },
      error: error => {
        this.saving.set(false);
        const issues = domainFieldIssues(error).filter(issue =>
          ['domains', 'alloweddomains', 'allowedemaildomains'].includes(issue.field),
        );
        if (issues.length > 0) {
          this.domainFieldErrorKey.set(this.validationMessageKey(issues[0].code));
          return;
        }
        this.mutationErrorKey.set('organization.domains.saveError');
      },
    });
  }

  private validationMessageKey(code: string): string {
    switch (code) {
      case 'VALIDATION_REQUIRED':
        return 'organization.domains.errors.required';
      case 'VALIDATION_TOO_LONG':
      case 'VALIDATION_INVALID_FORMAT':
      case 'VALIDATION_INVALID':
        return 'organization.domains.errors.invalid';
      default:
        return 'organization.domains.errors.server';
    }
  }

  private setDraft(domains: readonly string[]): void {
    this.domainDraft.set([...domains]);
    this.impact.set(null);
    this.impactDomains.set(null);
    this.impactErrorKey.set(null);
  }
}
