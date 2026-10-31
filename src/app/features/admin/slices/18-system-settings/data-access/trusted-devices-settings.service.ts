import { HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map, throwError } from 'rxjs';

import { HttpGenericService, skipErrorToast } from '../../../../../core/http';
import { skipCaseConversion } from '../../../../../core/interceptors/case-converter.interceptor';
import { OrganizationScopedStorageService } from '../../../../../core/organization/organization-scoped-storage.service';
import type { ParameterScope } from '../../01-parameters-catalog/data-access/global-parameter.model';
import { PARAMETERS_ENDPOINT } from '../../01-parameters-catalog/data-access/parameters.service';
import { ParameterMutationService } from '../../02-parameter-mutation/data-access/parameter-mutation.service';
import { MAX_TRUSTED_DEVICES } from './system-settings-form';

/** Registry key of the maximum of trusted devices, owned by Backoffice and read by Users (T01). */
export const TRUSTED_DEVICES_PARAMETER_KEY = 'PAR-27';

/** How many trusted devices each user can have (0 turns the feature off). */
export interface TrustedDevicesSetting {
  devices: number;
  scope: ParameterScope;
}

/**
 * Reads the answer of `GET /backoffice/parameters/PAR-27`. A missing scope or value outside 0..10
 * throws so the screen never treats an unknown policy as an editable organization setting.
 */
export function toTrustedDevicesSetting(raw: unknown): TrustedDevicesSetting {
  const { value, scope } = (raw ?? {}) as { value?: unknown; scope?: unknown };
  if (scope !== 'PLATFORM' && scope !== 'ORGANIZATION') {
    throw new Error(`${TRUSTED_DEVICES_PARAMETER_KEY} answered without a valid scope`);
  }
  if (
    typeof value !== 'number' ||
    !Number.isInteger(value) ||
    value < 0 ||
    value > MAX_TRUSTED_DEVICES
  ) {
    throw new Error(
      `${TRUSTED_DEVICES_PARAMETER_KEY} answered a value outside 0..${MAX_TRUSTED_DEVICES}`,
    );
  }
  return { devices: value, scope };
}

/**
 * Data access for the maximum of trusted devices (PAR-27). Users (T01) reads it from the parameter
 * registry; the settings screen exposes it only when Backoffice marks it organization-scoped.
 */
@Injectable({ providedIn: 'root' })
export class TrustedDevicesSettingsService {
  private readonly http = inject(HttpGenericService);
  private readonly mutation = inject(ParameterMutationService);
  private readonly scope = inject(OrganizationScopedStorageService).scope;

  /**
   * Skips the case converter like the rest of the parameters: only single-word fields are read.
   * The settings screen shows a failed read beside the field, with a retry: no global toast.
   * `enabled` keeps the request off a session that may not edit the SYS settings (for example a
   * person who only holds the organization Git grant).
   */
  settingResource(
    enabled: () => boolean = () => true,
  ): HttpResourceRef<TrustedDevicesSetting | undefined> {
    return this.http.resource<TrustedDevicesSetting>(
      () => {
        // Another organization or account reads its own value instead of keeping this one.
        this.scope();
        return enabled()
          ? {
              url: `${PARAMETERS_ENDPOINT}/${encodeURIComponent(TRUSTED_DEVICES_PARAMETER_KEY)}`,
              context: skipErrorToast(skipCaseConversion()),
            }
          : undefined;
      },
      { parse: toTrustedDevicesSetting },
    );
  }

  /**
   * Saves a new maximum (ADMIN only); platform-scoped definitions never issue a PUT.
   *
   * The backend validates the value before saving it, so a 2xx answer means the sent number is
   * the one stored. The body is not read back: an unreadable 2xx must not fail a save that already
   * happened. Concurrency is last-write-wins, because the PUT carries no expected version.
   */
  update(devices: number, scope: ParameterScope): Observable<TrustedDevicesSetting> {
    if (scope !== 'ORGANIZATION') {
      return throwError(() => new Error(`${TRUSTED_DEVICES_PARAMETER_KEY} is platform-only`));
    }
    return this.mutation
      .update(TRUSTED_DEVICES_PARAMETER_KEY, { value: devices, reason: '' })
      .pipe(map((): TrustedDevicesSetting => ({ devices, scope })));
  }
}
