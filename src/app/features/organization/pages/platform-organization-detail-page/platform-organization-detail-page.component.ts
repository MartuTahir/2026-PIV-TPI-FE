import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericCard,
  GenericConfirmModal,
  GenericDataList,
  GenericDisclosure,
  GenericEmptyState,
  GenericInput,
  GenericSkeleton,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { OrganizationBrandPreviewComponent } from '../../ui/organization-brand-preview/organization-brand-preview.component';
import { AllowedDomainListComponent } from '../../ui/allowed-domain-list/allowed-domain-list.component';
import { PermissionsService } from '../../../../core/services/permissions.service';
import {
  DISPLAY_NAME_MAX_LENGTH,
  logoUrlProblem,
} from '../../data-access/organization-branding.models';
import {
  platformOrganizationErrorKind,
  platformOrganizationFieldErrors,
} from '../../data-access/platform-organizations.errors';
import {
  normalizeAllowedEmailDomain,
  parseAllowedEmailDomains,
} from '../../data-access/organization-domains.models';
import { PlatformOrganizationStatus } from '../../data-access/platform-organizations.models';
import { PlatformOrganizationsService } from '../../data-access/platform-organizations.service';

/** Details and lifecycle actions for one platform organization. */
@Component({
  selector: 'app-platform-organization-detail-page',
  standalone: true,
  imports: [
    AllowedDomainListComponent,
    DatePipe,
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericCard,
    GenericEmptyState,
    GenericInput,
    GenericConfirmModal,
    GenericDataList,
    GenericDisclosure,
    GenericSkeleton,
    OrganizationBrandPreviewComponent,
    RouterLink,
    TPipe,
  ],
  templateUrl: './platform-organization-detail-page.component.html',
  styleUrl: './platform-organization-detail-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlatformOrganizationDetailPageComponent {
  private readonly i18n = inject(I18nPort);
  private readonly organizations = inject(PlatformOrganizationsService);
  private readonly permissions = inject(PermissionsService);

  readonly organizationId = input<string>();
  readonly suspendConfirmationOpen = signal(false);
  readonly mutationLoading = signal(false);
  readonly mutationError = signal<string | null>(null);
  readonly mutationSuccess = signal<string | null>(null);
  readonly domainsSubmitted = signal(false);
  readonly domainsSaving = signal(false);
  readonly domainsSuccess = signal(false);
  readonly domainsError = signal<string | null>(null);
  readonly allowedDomainDraft = signal('');
  readonly allowedDomainDraftError = signal<string | null>(null);
  readonly brandSaving = signal(false);
  readonly brandSuccess = signal(false);
  readonly brandError = signal<string | null>(null);
  readonly brandExpanded = signal(false);
  readonly brandServerFields = signal<readonly string[]>([]);
  protected readonly organization = this.organizations.organization(() => this.organizationId());
  readonly displayName = linkedSignal(() => this.organization.value()?.displayName ?? '');
  readonly logoUrl = linkedSignal(() => this.organization.value()?.logoUrl ?? '');
  readonly allowedEmailDomains = linkedSignal(() => [
    ...(this.organization.value()?.allowedEmailDomains ?? []),
  ]);

  protected readonly canSuspend = computed(() =>
    this.permissions.can('suspendPlatformOrganization'),
  );
  /** Branding is written with the same `platform.organization.write` permission as creation. */
  protected readonly canEditBrand = computed(() =>
    this.permissions.can('createPlatformOrganization'),
  );
  protected readonly displayNameErrorText = computed(() =>
    this.displayName().trim().length > DISPLAY_NAME_MAX_LENGTH ||
    this.brandServerFields().includes('displayName')
      ? 'organization.platform.brand.displayNameTooLong'
      : '',
  );
  protected readonly logoUrlErrorText = computed(() => {
    const problem = logoUrlProblem(this.logoUrl());
    if (problem === 'tooLong') return 'organization.platform.brand.logoUrlTooLong';
    if (problem || this.brandServerFields().includes('logoUrl')) {
      return 'organization.platform.brand.logoUrlInvalid';
    }
    return '';
  });
  private readonly revealBrandFeedback = effect(() => {
    if (
      this.brandError() ||
      this.brandSuccess() ||
      this.displayNameErrorText() ||
      this.logoUrlErrorText()
    ) {
      this.brandExpanded.set(true);
    }
  });
  protected readonly previewName = computed(() => {
    const displayName = this.displayName().trim();
    return displayName ? displayName : (this.organization.value()?.name ?? '');
  });
  protected readonly previewLogoUrl = computed(() =>
    logoUrlProblem(this.logoUrl()) ? '' : this.logoUrl().trim(),
  );
  protected readonly canManageDomains = computed(() =>
    this.permissions.can('managePlatformOrganizationDomains'),
  );
  protected readonly parsedDomains = computed(() =>
    parseAllowedEmailDomains(this.allowedEmailDomains()),
  );
  protected readonly domainsFieldError = computed(() => {
    const draftError = this.allowedDomainDraftError();
    if (draftError) return draftError;
    return this.domainsSubmitted() &&
      (this.parsedDomains().invalid.length > 0 || this.parsedDomains().duplicates.length > 0)
      ? 'organization.platform.allowedDomainsInvalid'
      : '';
  });

  protected statusLabel(status: PlatformOrganizationStatus): string {
    return this.i18n.t(
      status === 'ACTIVE'
        ? 'organization.platform.status.active'
        : 'organization.platform.status.suspended',
    );
  }

  protected statusTone(status: PlatformOrganizationStatus): 'success' | 'neutral' {
    return status === 'ACTIVE' ? 'success' : 'neutral';
  }

  protected errorKind(error: unknown): string {
    return platformOrganizationErrorKind(error);
  }

  protected retry(): void {
    this.organization.reload();
  }

  protected updateAllowedDomainDraft(value: string): void {
    this.allowedDomainDraft.set(value);
    this.allowedDomainDraftError.set(null);
  }

  protected addAllowedDomain(event?: Event): void {
    event?.preventDefault();
    this.allowedDomainDraftError.set(null);
    const domain = normalizeAllowedEmailDomain(this.allowedDomainDraft());
    if (!domain) {
      this.allowedDomainDraftError.set('organization.platform.allowedDomainsInvalid');
      return;
    }
    if (this.allowedEmailDomains().includes(domain)) {
      this.allowedDomainDraftError.set('organization.platform.allowedDomainsDuplicate');
      return;
    }
    this.allowedEmailDomains.update(domains => [...domains, domain]);
    this.allowedDomainDraft.set('');
  }

  protected removeAllowedDomain(domain: string): void {
    this.allowedEmailDomains.update(domains => domains.filter(item => item !== domain));
    this.allowedDomainDraftError.set(null);
  }

  protected saveAllowedDomains(): void {
    this.domainsSubmitted.set(true);
    this.domainsError.set(null);
    this.domainsSuccess.set(false);
    if (this.allowedDomainDraft().trim()) this.addAllowedDomain();
    const id = this.organizationId();
    const parsed = this.parsedDomains();
    if (
      !id ||
      parsed.invalid.length > 0 ||
      parsed.duplicates.length > 0 ||
      this.allowedDomainDraft().trim() ||
      this.allowedDomainDraftError() ||
      this.domainsSaving()
    ) {
      return;
    }

    this.domainsSaving.set(true);
    this.organizations
      .updateAllowedEmailDomains(id, { allowedEmailDomains: this.allowedEmailDomains() })
      .subscribe({
        next: () => {
          this.domainsSaving.set(false);
          this.domainsSuccess.set(true);
          this.allowedDomainDraft.set('');
          this.organization.reload();
        },
        error: (error: unknown) => {
          this.domainsSaving.set(false);
          this.domainsError.set(this.domainErrorKey(error));
        },
      });
  }

  protected updateDisplayName(value: string): void {
    this.displayName.set(value);
    this.brandServerFields.set([]);
  }

  protected updateLogoUrl(value: string): void {
    this.logoUrl.set(value);
    this.brandServerFields.set([]);
  }

  protected saveBrand(): void {
    const id = this.organizationId();
    this.brandError.set(null);
    this.brandSuccess.set(false);
    if (
      !id ||
      !this.canEditBrand() ||
      this.brandSaving() ||
      this.displayNameErrorText() ||
      this.logoUrlErrorText()
    ) {
      return;
    }

    this.brandSaving.set(true);
    this.organizations
      .updateBranding(id, {
        displayName: this.displayName().trim() || null,
        logoUrl: this.logoUrl().trim() || null,
        primaryColor: this.organization.value()?.primaryColor ?? null,
      })
      .subscribe({
        next: () => {
          this.brandSaving.set(false);
          this.brandSuccess.set(true);
          this.organization.reload();
        },
        error: (error: unknown) => {
          this.brandSaving.set(false);
          const fields = platformOrganizationFieldErrors(error).map(item => item.field as string);
          this.brandServerFields.set(fields);
          this.brandError.set(this.brandErrorKey(error, fields.length > 0));
        },
      });
  }

  protected openSuspendConfirmation(): void {
    if (!this.canSuspend() || this.mutationLoading()) return;
    this.mutationError.set(null);
    this.suspendConfirmationOpen.set(true);
  }

  protected confirmSuspend(): void {
    const organization = this.organization.value();
    const id = this.organizationId();
    if (!organization || !id || !this.canSuspend() || this.mutationLoading()) return;

    this.mutationLoading.set(true);
    this.mutationError.set(null);
    this.mutationSuccess.set(null);
    this.organizations.suspend(id).subscribe({
      next: () => {
        this.mutationLoading.set(false);
        this.suspendConfirmationOpen.set(false);
        this.mutationSuccess.set('organization.platform.suspendSuccess');
        this.organization.reload();
      },
      error: (error: unknown) => {
        this.mutationLoading.set(false);
        this.suspendConfirmationOpen.set(false);
        this.mutationError.set(this.mutationErrorKey(error, 'suspend'));
        if (this.errorKind(error) === 'notFound') this.organization.reload();
      },
    });
  }

  protected reactivate(): void {
    const id = this.organizationId();
    if (!id || !this.canSuspend() || this.mutationLoading()) return;

    this.mutationLoading.set(true);
    this.mutationError.set(null);
    this.mutationSuccess.set(null);
    this.organizations.reactivate(id).subscribe({
      next: () => {
        this.mutationLoading.set(false);
        this.mutationSuccess.set('organization.platform.reactivateSuccess');
        this.organization.reload();
      },
      error: (error: unknown) => {
        this.mutationLoading.set(false);
        this.mutationError.set(this.mutationErrorKey(error, 'reactivate'));
        if (this.errorKind(error) === 'notFound') this.organization.reload();
      },
    });
  }

  private mutationErrorKey(error: unknown, action: 'suspend' | 'reactivate'): string {
    switch (platformOrganizationErrorKind(error)) {
      case 'forbidden':
        return 'organization.platform.forbiddenDescription';
      case 'notFound':
        return 'organization.platform.detailNotFoundDescription';
      default:
        return `organization.platform.${action}Error`;
    }
  }

  private brandErrorKey(error: unknown, hasFieldErrors: boolean): string {
    switch (platformOrganizationErrorKind(error)) {
      case 'forbidden':
        return 'organization.platform.forbiddenDescription';
      case 'validation':
        return hasFieldErrors
          ? 'organization.platform.createValidation'
          : 'organization.platform.brand.saveError';
      case 'notFound':
        return 'organization.platform.detailNotFoundDescription';
      default:
        return 'organization.platform.brand.saveError';
    }
  }

  private domainErrorKey(error: unknown): string {
    switch (platformOrganizationErrorKind(error)) {
      case 'forbidden':
        return 'organization.platform.forbiddenDescription';
      case 'conflict':
        return 'organization.platform.allowedDomainsConflict';
      default:
        return 'organization.platform.allowedDomainsError';
    }
  }
}
