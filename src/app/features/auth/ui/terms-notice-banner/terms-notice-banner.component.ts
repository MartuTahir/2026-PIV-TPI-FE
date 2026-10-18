import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';

import { GenericButton, GenericCallout } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { TokenStoreService } from '../../../../core/services/token-store.service';
import { TermsService } from '../../data-access/terms.service';

/**
 * Interim fallback for DEC-T15: a simple banner for the two non-blocking notice
 * scenarios (4a/5a). The in-app notification bell is the intended long-term channel
 * once `tpi-notifications` registers the trigger — this is deliberately disposable,
 * a single component the shell can drop without touching the backend.
 *
 * Visible only when there is a newer version the account hasn't accepted or dismissed,
 * and the gate isn't already blocking it (that case shows `/accept-terms` instead).
 */
@Component({
  selector: 'app-terms-notice-banner',
  standalone: true,
  imports: [DatePipe, GenericButton, GenericCallout, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './terms-notice-banner.component.html',
  styleUrl: './terms-notice-banner.component.css',
})
export class TermsNoticeBannerComponent {
  private readonly tokenStore = inject(TokenStoreService);
  private readonly termsService = inject(TermsService);

  /** Whether the session claims call for the notice at all - the document is only fetched then. */
  private readonly wanted = computed(
    () => this.tokenStore.newerTermsAvailable() && !this.tokenStore.termsReacceptanceRequired(),
  );

  private readonly currentTermsResource = this.termsService.currentTermsResource(this.wanted);
  protected readonly doc = computed(() => this.currentTermsResource.value());

  protected readonly visible = computed(() => this.wanted() && !!this.doc());

  protected readonly dismissing = signal(false);
  protected readonly accepting = signal(false);

  /** "Entendido": marks the notice seen without formally accepting it (scenarios 4a/5a). */
  protected dismiss(): void {
    if (this.dismissing()) return;
    this.dismissing.set(true);
    this.termsService.dismissTermsNotice().subscribe({
      next: () => {
        this.dismissing.set(false);
        this.tokenStore.patchClaims({ newerTermsAvailable: false });
      },
      error: () => this.dismissing.set(false),
    });
  }

  /** "Aceptar ya mismo": accepts ahead of the enforcementDate, while there's still time. */
  protected acceptNow(): void {
    const versionCode = this.doc()?.versionCode;
    if (!versionCode || this.accepting()) return;
    this.accepting.set(true);
    this.termsService.acceptTerms(versionCode).subscribe({
      next: () => {
        this.accepting.set(false);
        this.tokenStore.patchClaims({
          newerTermsAvailable: false,
          termsReacceptanceRequired: false,
        });
      },
      error: () => this.accepting.set(false),
    });
  }
}
