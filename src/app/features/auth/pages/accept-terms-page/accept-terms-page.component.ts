import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

import { GenericButton, GenericCallout, GenericConfirmModal, GenericTitle } from '@2026-p4-fe/ui';

import { AuthService } from '../../../../core/auth/auth.service';
import {
  authScopedPath,
  defaultAuthenticatedPath,
} from '../../../../core/auth/auth-navigation.util';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { LanguageSwitcherComponent } from '../../../../core/layout/language-switcher/language-switcher.component';
import { TokenStoreService } from '../../../../core/services/token-store.service';
import { TermsService } from '../../data-access/terms.service';
import { TermsAcceptanceComponent } from '../../ui/terms-acceptance/terms-acceptance.component';

/**
 * Mandatory gate (`gatesGuard`'s 4th check, scenarios 2a/5b/6): never accepted, or the active
 * version's `enforcementDate` already passed. Unlike the registration forms, there is no
 * checkbox here — the backend already decided this blocks, so the choice is just Accept or
 * reject (DEC-T03: rejecting is logging out, with the same gate waiting on the next login).
 */
@Component({
  selector: 'app-accept-terms-page',
  standalone: true,
  imports: [
    GenericButton,
    GenericCallout,
    GenericConfirmModal,
    GenericTitle,
    TermsAcceptanceComponent,
    LanguageSwitcherComponent,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './accept-terms-page.component.html',
  styleUrl: './accept-terms-page.component.css',
})
export class AcceptTermsPageComponent {
  private readonly authService = inject(AuthService);
  private readonly tokenStore = inject(TokenStoreService);
  private readonly termsService = inject(TermsService);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nPort);

  protected readonly role = computed(() => this.tokenStore.roles()[0] ?? 'STUDENT');
  /** `versionCode` the shared widget resolved; null while it is unknown/unavailable. */
  protected readonly termsVersion = signal<string | null>(null);
  protected readonly rejectConfirmOpen = signal(false);
  protected readonly busy = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  protected accept(): void {
    const version = this.termsVersion();
    if (!version || this.busy()) return;
    this.busy.set(true);
    this.errorMessage.set(null);
    this.termsService.acceptTerms(version).subscribe({
      next: () => {
        this.busy.set(false);
        this.tokenStore.patchClaims({
          termsReacceptanceRequired: false,
          newerTermsAvailable: false,
        });
        void this.router.navigateByUrl(defaultAuthenticatedPath(this.router));
      },
      error: () => {
        this.busy.set(false);
        this.errorMessage.set(this.i18n.t('auth.acceptTerms.errors.acceptFailed'));
      },
    });
  }

  /** "No acepto" (DEC-T03): ending the session; the same gate repeats on the next login. */
  protected reject(): void {
    if (this.busy()) return;
    this.busy.set(true);
    const loginUrl = authScopedPath(this.router, 'login');
    this.authService.logout().subscribe({
      next: () => void this.router.navigateByUrl(loginUrl),
      error: () => void this.router.navigateByUrl(loginUrl),
    });
  }
}
