import { HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { API } from '../../../../../core/config/api.config';
import { HttpGenericService, skipErrorToast } from '../../../../../core/http';
import { OrganizationScopedStorageService } from '../../../../../core/organization/organization-scoped-storage.service';
import { MAX_TRUSTED_DEVICES } from './system-settings-form';

/** How many trusted devices each user of the organization can have (0 turns the feature off). */
export interface TrustedDevicesSetting {
  devices: number;
}

/**
 * Reads the answer of the organization setting. A value outside 0..10 throws, so the screen never
 * shows a maximum the backend would not accept.
 */
export function toTrustedDevicesSetting(raw: unknown): TrustedDevicesSetting {
  const value = (raw as { trustedDevicesMax?: unknown } | null)?.trustedDevicesMax;
  if (
    typeof value !== 'number' ||
    !Number.isInteger(value) ||
    value < 0 ||
    value > MAX_TRUSTED_DEVICES
  ) {
    throw new Error(`The trusted devices maximum is outside 0..${MAX_TRUSTED_DEVICES}`);
  }
  return { devices: value };
}

/**
 * Data access for the maximum of trusted devices of the signed-in organization (Users). Until the
 * organization sets its own, Users answers the platform value (PAR-27).
 */
@Injectable({ providedIn: 'root' })
export class TrustedDevicesSettingsService {
  private readonly http = inject(HttpGenericService);
  private readonly scope = inject(OrganizationScopedStorageService).scope;

  /**
   * The settings screen shows a failed read beside the field, with a retry: no global toast.
   * `enabled` keeps the request off a session without the organization capability, and reading the
   * scope refetches the value when the organization or account changes.
   */
  settingResource(enabled: () => boolean): HttpResourceRef<TrustedDevicesSetting | undefined> {
    return this.http.resource<TrustedDevicesSetting>(
      () => {
        this.scope();
        return enabled()
          ? { url: API.myOrganizationTrustedDevicesSettings, context: skipErrorToast() }
          : undefined;
      },
      { parse: toTrustedDevicesSetting },
    );
  }

  /** The settings screen shows a failure next to the field, so there is no global toast. */
  update(devices: number): Observable<TrustedDevicesSetting> {
    return this.http
      .put<unknown, { trustedDevicesMax: number }>(
        API.myOrganizationTrustedDevicesSettings,
        { trustedDevicesMax: devices },
        { context: skipErrorToast() },
      )
      .pipe(map(toTrustedDevicesSetting));
  }
}
