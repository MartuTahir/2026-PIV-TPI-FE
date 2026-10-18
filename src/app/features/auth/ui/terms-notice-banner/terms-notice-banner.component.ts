import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { GenericButton, GenericCallout } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { TermsOfServiceDocument } from '../../../../core/models/auth.model';

/**
 * Interim fallback for DEC-T15: a simple banner for the two non-blocking notice
 * scenarios (4a/5a). The in-app notification bell is the intended long-term channel
 * once `tpi-notifications` registers the trigger — this is deliberately disposable,
 * a single component the shell can drop without touching the backend.
 *
 * Purely presentational: the host (the shell) owns the session claims, the shared
 * terms resource, and the dismiss/accept requests, and hands this component only
 * what it needs to render and the actions to emit.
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
  readonly visible = input(false);
  readonly doc = input<TermsOfServiceDocument | undefined>(undefined);
  readonly dismissing = input(false);
  readonly accepting = input(false);
  /** Set by the host when the last dismiss/accept request failed; cleared on the next try. */
  readonly error = input(false);

  /** "Entendido": marks the notice seen without formally accepting it (scenarios 4a/5a). */
  readonly dismiss = output<void>();
  /** "Aceptar ya mismo": accepts ahead of the enforcementDate, while there's still time. */
  readonly acceptNow = output<void>();
}
