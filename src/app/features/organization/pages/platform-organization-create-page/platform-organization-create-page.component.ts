import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  viewChildren,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericCard,
  GenericDisclosure,
  GenericInput,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { PageComponent } from '../../../../core/layout/page/page.component';
import { OrganizationBrandPreviewComponent } from '../../ui/organization-brand-preview/organization-brand-preview.component';
import { AllowedDomainListComponent } from '../../ui/allowed-domain-list/allowed-domain-list.component';
import {
  PlatformOrganizationField,
  PlatformOrganizationFieldError,
  platformOrganizationErrorKind,
  platformOrganizationFieldErrors,
} from '../../data-access/platform-organizations.errors';
import {
  DISPLAY_NAME_MAX_LENGTH,
  logoUrlProblem,
} from '../../data-access/organization-branding.models';
import {
  normalizeAllowedEmailDomain,
  parseAllowedEmailDomains,
} from '../../data-access/organization-domains.models';
import {
  CreatePlatformOrganizationRequest,
  PlatformOrganization,
} from '../../data-access/platform-organizations.models';
import { PlatformOrganizationsService } from '../../data-access/platform-organizations.service';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** Same rule as `PlatformOrganizationCreateRequest.slug` in Users: lowercase, 3 to 40 characters. */
const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{2,39}$/;
const NAME_MAX_LENGTH = 160;

/** Platform form for creating an organization and issuing its first administrator invitation. */
@Component({
  selector: 'app-platform-organization-create-page',
  standalone: true,
  imports: [
    AllowedDomainListComponent,
    DatePipe,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericCard,
    GenericDisclosure,
    GenericInput,
    OrganizationBrandPreviewComponent,
    PageComponent,
    RouterLink,
    TPipe,
  ],
  templateUrl: './platform-organization-create-page.component.html',
  styleUrl: './platform-organization-create-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlatformOrganizationCreatePageComponent {
  private readonly organizations = inject(PlatformOrganizationsService);
  private readonly injector = inject(Injector);
  private readonly fields = viewChildren(GenericInput);

  readonly slug = signal('');
  readonly name = signal('');
  readonly displayName = signal('');
  readonly logoUrl = signal('');
  readonly brandExpanded = signal(false);
  readonly initialAdminEmail = signal('');
  readonly allowedDomainDraft = signal('');
  readonly allowedEmailDomains = signal<string[]>([]);
  readonly allowedDomainDraftError = signal<string | null>(null);
  readonly submitted = signal(false);
  readonly loading = signal(false);
  readonly createdOrganization = signal<PlatformOrganization | null>(null);
  readonly errorKey = signal<string | null>(null);
  readonly serverFieldErrors = signal<readonly PlatformOrganizationFieldError[]>([]);

  protected readonly normalizedSlug = computed(() => this.slug().trim().toLowerCase());
  protected readonly slugErrorText = computed(() => {
    if (this.submitted()) {
      const slug = this.normalizedSlug();
      if (!slug) return 'organization.platform.required';
      if (!SLUG_PATTERN.test(slug)) return 'organization.platform.slugInvalid';
    }
    return this.serverFieldErrorKey('slug');
  });
  protected readonly nameErrorText = computed(() => {
    if (this.submitted()) {
      const name = this.name().trim();
      if (!name) return 'organization.platform.required';
      if (name.length > NAME_MAX_LENGTH) return 'organization.platform.nameTooLong';
    }
    return this.serverFieldErrorKey('name');
  });
  protected readonly displayNameErrorText = computed(() => {
    if (this.displayName().trim().length > DISPLAY_NAME_MAX_LENGTH) {
      return 'organization.platform.brand.displayNameTooLong';
    }
    return this.serverFieldErrorKey('displayName');
  });
  protected readonly logoUrlErrorText = computed(() => {
    const problem = logoUrlProblem(this.logoUrl());
    if (problem === 'tooLong') return 'organization.platform.brand.logoUrlTooLong';
    if (problem) return 'organization.platform.brand.logoUrlInvalid';
    return this.serverFieldErrorKey('logoUrl');
  });
  private readonly revealBrandErrors = effect(() => {
    const submitted = this.submitted();
    // Each submit resets these errors even when the local validation message is unchanged.
    const serverErrors = this.serverFieldErrors();
    if (this.displayNameErrorText() || this.logoUrlErrorText()) {
      this.brandExpanded.set(true);
      if (
        submitted ||
        serverErrors.some(error => error.field === 'displayName' || error.field === 'logoUrl')
      ) {
        afterNextRender(
          () => {
            if (this.displayNameErrorText() || this.logoUrlErrorText()) {
              this.fields()
                .find(field => field.error())
                ?.focus();
            }
          },
          { injector: this.injector },
        );
      }
    }
  });
  /** Brand preview inputs: only a valid https logo is previewed. */
  protected readonly previewName = computed(() => this.displayName().trim() || this.name().trim());
  protected readonly previewLogoUrl = computed(() =>
    logoUrlProblem(this.logoUrl()) ? '' : this.logoUrl().trim(),
  );
  protected readonly emailError = computed(() => {
    if (!this.submitted()) return false;
    return !EMAIL_PATTERN.test(this.initialAdminEmail().trim());
  });
  protected readonly emailErrorText = computed(() => {
    if (this.emailError()) {
      return this.initialAdminEmail().trim()
        ? 'organization.platform.emailInvalid'
        : 'organization.platform.required';
    }
    return (
      this.serverFieldErrorKey('initialAdminEmail') ||
      (this.initialAdminDomainMismatch() ? 'organization.platform.initialAdminDomainMismatch' : '')
    );
  });
  protected readonly allowedDomains = computed(() =>
    parseAllowedEmailDomains(this.allowedEmailDomains()),
  );
  protected readonly allowedDomainsError = computed(
    () =>
      this.allowedDomainDraftError() ??
      (this.serverFieldErrorKey('allowedEmailDomains') || null) ??
      (this.submitted() &&
      (this.allowedDomains().invalid.length > 0 || this.allowedDomains().duplicates.length > 0)
        ? 'organization.platform.allowedDomainsInvalid'
        : ''),
  );
  protected readonly initialAdminDomainMismatch = computed(() => {
    const email = this.initialAdminEmail().trim().toLowerCase();
    const domainPolicy = this.allowedDomains();
    if (
      !EMAIL_PATTERN.test(email) ||
      domainPolicy.invalid.length > 0 ||
      domainPolicy.domains.length === 0
    ) {
      return false;
    }
    const domain = email.slice(email.lastIndexOf('@') + 1);
    return !domainPolicy.domains.includes(domain);
  });
  protected readonly isValid = computed(
    () =>
      SLUG_PATTERN.test(this.normalizedSlug()) &&
      this.name().trim().length > 0 &&
      this.name().trim().length <= NAME_MAX_LENGTH &&
      !this.displayNameErrorText() &&
      !this.logoUrlErrorText() &&
      EMAIL_PATTERN.test(this.initialAdminEmail().trim()) &&
      this.allowedDomains().invalid.length === 0 &&
      this.allowedDomains().duplicates.length === 0 &&
      !this.allowedDomainDraft().trim() &&
      !this.allowedDomainsError() &&
      !this.initialAdminDomainMismatch(),
  );

  /** The identifier is always lowercase, as the backend only accepts `[a-z0-9-]`. */
  protected updateSlug(value: string): void {
    this.slug.set(value.toLowerCase());
    this.clearServerFieldError('slug');
  }

  protected updateName(value: string): void {
    this.name.set(value);
    this.clearServerFieldError('name');
  }

  protected updateDisplayName(value: string): void {
    this.displayName.set(value);
    this.clearServerFieldError('displayName');
  }

  protected updateLogoUrl(value: string): void {
    this.logoUrl.set(value);
    this.clearServerFieldError('logoUrl');
  }

  protected updateInitialAdminEmail(value: string): void {
    this.initialAdminEmail.set(value);
    this.clearServerFieldError('initialAdminEmail');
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
    this.clearServerFieldError('allowedEmailDomains');
  }

  protected removeAllowedDomain(domain: string): void {
    this.allowedEmailDomains.update(domains => domains.filter(item => item !== domain));
    this.allowedDomainDraftError.set(null);
    this.clearServerFieldError('allowedEmailDomains');
  }

  protected submit(): void {
    this.submitted.set(true);
    this.errorKey.set(null);
    this.serverFieldErrors.set([]);
    if (this.allowedDomainDraft().trim()) this.addAllowedDomain();
    if (!this.isValid() || this.loading()) return;

    const request: CreatePlatformOrganizationRequest = {
      slug: this.normalizedSlug(),
      name: this.name().trim(),
      initialAdminEmail: this.initialAdminEmail().trim(),
      allowedEmailDomains: this.allowedEmailDomains(),
      ...(this.displayName().trim() && { displayName: this.displayName().trim() }),
      ...(this.logoUrl().trim() && { logoUrl: this.logoUrl().trim() }),
    };

    this.loading.set(true);
    this.organizations.create(request).subscribe({
      next: organization => {
        this.loading.set(false);
        this.createdOrganization.set(organization);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.serverFieldErrors.set(platformOrganizationFieldErrors(error));
        this.errorKey.set(this.errorMessageKey(error));
      },
    });
  }

  private clearServerFieldError(field: PlatformOrganizationField): void {
    if (this.serverFieldErrors().some(item => item.field === field)) {
      this.serverFieldErrors.update(items => items.filter(item => item.field !== field));
    }
  }

  /** Translation key of the message the backend gave for a field, or an empty string. */
  private serverFieldErrorKey(field: PlatformOrganizationField): string {
    const item = this.serverFieldErrors().find(error => error.field === field);
    if (!item) return '';
    switch (field) {
      case 'slug':
        return item.code === 'required'
          ? 'organization.platform.required'
          : 'organization.platform.slugInvalid';
      case 'name':
        return item.code === 'required'
          ? 'organization.platform.required'
          : 'organization.platform.nameTooLong';
      case 'displayName':
        return 'organization.platform.brand.displayNameTooLong';
      case 'logoUrl':
        return 'organization.platform.brand.logoUrlInvalid';
      case 'initialAdminEmail':
        return item.code === 'required'
          ? 'organization.platform.required'
          : 'organization.platform.emailInvalid';
      case 'allowedEmailDomains':
        return 'organization.platform.allowedDomainsInvalid';
    }
  }

  private errorMessageKey(error: unknown): string {
    switch (platformOrganizationErrorKind(error)) {
      case 'validation':
        return this.serverFieldErrors().length > 0
          ? 'organization.platform.createValidation'
          : 'organization.platform.createError';
      case 'conflict':
        return 'organization.platform.createConflict';
      case 'forbidden':
        return 'organization.platform.forbiddenDescription';
      case 'notFound':
        return 'organization.platform.createNotFound';
      default:
        return 'organization.platform.createError';
    }
  }
}
