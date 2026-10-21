import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { SystemSettingsService } from '../../config/system-settings';
import { TPipe } from '../../i18n';

/**
 * Brand of the shell: the logo configured for the organization (SYS-07) or, when there is
 * none or it cannot be loaded, the institutional text. The desktop rail and the top bar
 * (which shows the brand on narrow screens) share it.
 */
@Component({
  selector: 'app-organization-brand',
  standalone: true,
  imports: [RouterLink, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a class="brand-link" [routerLink]="homePath()" [attr.aria-label]="'navbar.home' | t">
      @if (logoUrl(); as logo) {
        <img class="brand-logo" [src]="logo" alt="" (error)="onLogoError()" />
      } @else {
        <!-- ui-review: TUP is the institutional brand fallback, not translatable interface copy. -->
        <span class="brand-text">TUP</span>
      }
    </a>
  `,
  styleUrl: './organization-brand.component.css',
})
export class OrganizationBrandComponent {
  /** Where the brand takes the user: the first destination of their role. */
  readonly homePath = input('/dashboard');

  private readonly settings = inject(SystemSettingsService);

  /** Logo that failed to load, so a later, different one is still tried. */
  private readonly failedLogo = signal<string | null>(null);

  /** The logo to draw, or null to draw the institutional text. */
  protected readonly logoUrl = computed(() => {
    const logo = this.settings.settings().organizationLogo;
    return logo && logo !== this.failedLogo() ? logo : null;
  });

  protected onLogoError(): void {
    this.failedLogo.set(this.settings.settings().organizationLogo);
  }
}
