import { HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { HttpGenericService } from '../../../../../core/http';
import { skipCaseConversion } from '../../../../../core/interceptors/case-converter.interceptor';
import { PARAMETERS_ENDPOINT } from '../../01-parameters-catalog/data-access/parameters.service';
import { ParameterMutationService } from '../../02-parameter-mutation/data-access/parameter-mutation.service';
import { MAX_TRUSTED_DEVICES } from './system-settings-form';

/** Registry key of the maximum of trusted devices, owned by Backoffice and read by Users (T01). */
export const TRUSTED_DEVICES_PARAMETER_KEY = 'PAR-27';

/** How many trusted devices each user can have (0 turns the feature off) and its version. */
export interface TrustedDevicesSetting {
  devices: number;
  version: number;
}

/**
 * Reads the answer of `GET`/`PUT /backoffice/parameters/PAR-27` (`key`, `value`, `version`, plus
 * metadata that is ignored). A value that is not a whole number from 0 to 10 throws, so the
 * resource ends in error instead of showing a number the backend would never store.
 */
export function toTrustedDevicesSetting(raw: unknown): TrustedDevicesSetting {
  const { value, version } = (raw ?? {}) as { value?: unknown; version?: unknown };
  if (
    typeof value !== 'number' ||
    !Number.isInteger(value) ||
    value < 0 ||
    value > MAX_TRUSTED_DEVICES ||
    typeof version !== 'number'
  ) {
    throw new Error(
      `${TRUSTED_DEVICES_PARAMETER_KEY} answered a value outside 0..${MAX_TRUSTED_DEVICES}`,
    );
  }
  return { devices: value, version };
}

/**
 * Data access for the maximum of trusted devices (PAR-27). It is a global parameter, not a system
 * setting (SYS), because Users (T01) reads it from the registry; the settings screen edits it
 * beside the others. It reuses the parameter update, which versions the change and publishes it.
 */
@Injectable({ providedIn: 'root' })
export class TrustedDevicesSettingsService {
  private readonly http = inject(HttpGenericService);
  private readonly mutation = inject(ParameterMutationService);

  /** Skips the case converter like the rest of the parameters: only single-word fields are read. */
  settingResource(): HttpResourceRef<TrustedDevicesSetting | undefined> {
    return this.http.resource<TrustedDevicesSetting>(
      () => ({
        url: `${PARAMETERS_ENDPOINT}/${encodeURIComponent(TRUSTED_DEVICES_PARAMETER_KEY)}`,
        context: skipCaseConversion(),
      }),
      { parse: toTrustedDevicesSetting },
    );
  }

  /** Saves a new maximum (ADMIN only); 400 when it is outside 0..10. */
  update(devices: number): Observable<TrustedDevicesSetting> {
    return this.mutation
      .update(TRUSTED_DEVICES_PARAMETER_KEY, { value: devices, reason: '' })
      .pipe(map(toTrustedDevicesSetting));
  }
}
