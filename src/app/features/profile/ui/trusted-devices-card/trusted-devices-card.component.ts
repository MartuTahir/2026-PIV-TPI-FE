import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericEmptyState,
  GenericModal,
  GenericSpinner,
  GenericText,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import { PROFILE_HELP_TOPICS } from '../../help-topics';
import { formatRelative } from '../../data-access/relative-time';
import { TrustedDevice, TrustedDevicesList } from '../../data-access/trusted-devices.api';

/** What the confirmation modal is about: one device, or all of them. */
type Revocation = { kind: 'one'; device: TrustedDevice } | { kind: 'all' };

/** A device with the strings the template shows. */
interface DeviceRow {
  device: TrustedDevice;
  name: string;
  location: string;
  lastUsedRelative: string;
  lastUsedExact: string;
}

/** Presentational card of trusted devices. It does not call the backend. */
@Component({
  selector: 'app-trusted-devices-card',
  standalone: true,
  imports: [
    OverlayFocusDirective,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericEmptyState,
    GenericModal,
    GenericSpinner,
    GenericText,
    GenericTitle,
    HelpHintComponent,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './trusted-devices-card.component.html',
  styleUrl: './trusted-devices-card.component.css',
})
export class TrustedDevicesCardComponent {
  private readonly i18n = inject(I18nPort);

  /** Null until the first read answers. */
  readonly list = input<TrustedDevicesList | null>(null);
  /** A request that changes the list is running. */
  readonly busy = input(false);
  /** The first read failed: nothing to show yet, so the card offers to retry. */
  readonly loadFailed = input(false);

  readonly retry = output<void>();
  readonly revokeOne = output<TrustedDevice>();
  readonly revokeAll = output<void>();

  protected readonly help = PROFILE_HELP_TOPICS;
  protected readonly pending = signal<Revocation | null>(null);
  protected readonly modalOpen = computed(() => this.pending() !== null);

  protected readonly rows = computed<DeviceRow[]>(() => {
    const locale = this.i18n.locale();
    const now = Date.now();
    return (this.list()?.items ?? []).map(device => {
      const lastUsed = new Date(device.lastUsedAt);
      return {
        device,
        name: `${device.device} · ${device.browser}`,
        location: [device.city, device.country].filter(Boolean).join(', '),
        lastUsedRelative: formatRelative(lastUsed, locale, now),
        lastUsedExact: lastUsed.toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' }),
      };
    });
  });

  protected readonly disabledByAdmin = computed(() => this.list()?.maxDevices === 0);
  /** Key, not text: the template translates it, so it follows a language change. */
  protected readonly modalTitleKey = computed(() =>
    this.pending()?.kind === 'all'
      ? 'profile.trustedDevices.confirmAllTitle'
      : 'profile.trustedDevices.confirmOneTitle',
  );
  protected readonly pendingName = computed(() => {
    const pending = this.pending();
    return pending?.kind === 'one' ? `${pending.device.device} · ${pending.device.browser}` : '';
  });

  protected readonly pendingIsCurrent = computed(() => {
    const pending = this.pending();
    return pending?.kind === 'one' && pending.device.current;
  });

  protected askOne(device: TrustedDevice): void {
    if (!this.busy()) this.pending.set({ kind: 'one', device });
  }

  protected askAll(): void {
    if (!this.busy() && (this.list()?.items.length ?? 0) > 0) this.pending.set({ kind: 'all' });
  }

  protected cancel(): void {
    this.pending.set(null);
  }

  protected onModalOpen(open: boolean): void {
    if (!open) this.cancel();
  }

  protected confirm(): void {
    const pending = this.pending();
    if (!pending) return;
    this.pending.set(null);
    if (pending.kind === 'one') this.revokeOne.emit(pending.device);
    else this.revokeAll.emit();
  }
}
