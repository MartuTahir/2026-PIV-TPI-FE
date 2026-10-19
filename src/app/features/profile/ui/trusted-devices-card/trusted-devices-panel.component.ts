import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';

import { I18nPort } from '../../../../core/i18n';
import { ApiError } from '../../../../core/models/problem-details.model';
import { ToastService } from '../../../../core/services/toast.service';
import {
  TrustedDevice,
  TrustedDevicesApi,
  TrustedDevicesList,
} from '../../data-access/trusted-devices.api';
import { TrustedDevicesCardComponent } from './trusted-devices-card.component';

const ERROR_KEYS: Record<string, string> = {
  'trusted-device-not-found': 'profile.trustedDevices.errors.notFound',
};

/** Owns the trusted-device requests. The card stays free of HTTP. */
@Component({
  selector: 'app-trusted-devices-panel',
  standalone: true,
  imports: [TrustedDevicesCardComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (!disabledByAdmin()) {
      <app-trusted-devices-card
        [list]="list()"
        [busy]="busy()"
        [loadFailed]="loadFailed()"
        (retry)="reload()"
        (revokeOne)="revokeOne($event)"
        (revokeAll)="revokeAll()"
      />
    }
  `,
})
export class TrustedDevicesPanelComponent {
  private readonly api = inject(TrustedDevicesApi);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nPort);

  protected readonly list = signal<TrustedDevicesList | null>(null);
  /** The administrator turned the feature off (limit 0): the whole section is hidden. */
  protected readonly disabledByAdmin = computed(() => this.list()?.maxDevices === 0);
  protected readonly busy = signal(false);
  /** The first read failed: nothing to show yet, so the card offers to retry. */
  protected readonly loadFailed = signal(false);

  constructor() {
    this.reload();
  }

  protected reload(): void {
    this.loadFailed.set(false);
    this.api.list().subscribe({
      next: list => this.list.set(list),
      error: () => {
        // A failed refresh keeps the list on screen; only the first read has nothing to show.
        if (!this.list()) this.loadFailed.set(true);
      },
    });
  }

  protected revokeOne(device: TrustedDevice): void {
    this.run(this.api.revoke(device.id), 'profile.trustedDevices.revokedOne');
  }

  protected revokeAll(): void {
    this.run(this.api.revokeAll(), 'profile.trustedDevices.revokedAll');
  }

  private run(request: ReturnType<TrustedDevicesApi['revoke']>, successKey: string): void {
    if (this.busy()) return;
    this.busy.set(true);
    request.subscribe({
      next: () => {
        this.busy.set(false);
        this.toast.success(this.i18n.t(successKey));
        this.reload();
      },
      error: (error: unknown) => {
        this.busy.set(false);
        const slug = error instanceof ApiError ? error.slug : null;
        if (slug === 'trusted-device-not-found') {
          // It was already gone (revoked elsewhere, expired or trimmed): show the real list.
          this.toast.warning(this.i18n.t(ERROR_KEYS[slug]));
          this.reload();
          return;
        }
        this.toast.error(this.i18n.t('profile.trustedDevices.errors.unknown'));
      },
    });
  }
}
