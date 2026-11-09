import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';

import { OrganizationContextService } from '../../../../core/organization/organization-context.service';
import { TPipe } from '../../../../core/i18n';
import { PrivacyApi } from '../../data-access/privacy.api';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Footer link to the data contact of the institution, the channel the terms promise for exercising
 * the ARCO rights. It reads the public terms of the organization, so it also shows without a
 * session. Nothing renders while the organization is unknown or has no contact: it never invents one.
 */
@Component({
  selector: 'app-data-contact-link',
  standalone: true,
  imports: [TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (contact(); as value) {
      <p class="contact">
        {{ 'privacy.footer.label' | t }}
        @if (isEmail()) {
          <a [href]="'mailto:' + value">{{ value }}</a>
        } @else {
          <span>{{ value }}</span>
        }
      </p>
    }
  `,
  styles: `
    .contact {
      margin: 0;
      font-size: var(--fs-sm, 0.875rem);
      color: var(--tpi-text-secondary);
      text-align: center;
    }
    a {
      color: inherit;
      text-decoration: underline;
    }
  `,
})
export class DataContactLinkComponent {
  private readonly organization = inject(OrganizationContextService);
  private readonly terms = inject(PrivacyApi).publicTermsResource(() => this.organization.slug());

  protected readonly contact = computed(() => {
    const value = this.terms.value()?.profile.dataContact?.trim();
    return value === undefined || value === '' ? null : value;
  });
  protected readonly isEmail = computed(() => EMAIL.test(this.contact() ?? ''));
}
