import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { API } from '../../../core/config/api.config';

/** A browser the person chose to remember after the second factor. */
export interface TrustedDevice {
  id: string;
  device: string;
  browser: string;
  ipAddress: string | null;
  country: string | null;
  city: string | null;
  createdAt: string;
  lastUsedAt: string;
  /** The browser making the request. */
  current: boolean;
}

/** The person's trusted devices and the limit the administrator set. */
export interface TrustedDevicesList {
  /** Most devices a person may keep. Zero means the feature is turned off. */
  maxDevices: number;
  /** How many old devices this read removed because the limit went down. */
  trimmed: number;
  items: TrustedDevice[];
}

/** Trusted-device calls. The card does not use this; the panel does. */
@Injectable({ providedIn: 'root' })
export class TrustedDevicesApi {
  private readonly http = inject(HttpClient);

  list(): Observable<TrustedDevicesList> {
    return this.http.get<TrustedDevicesList>(API.trustedDevices);
  }

  /** Stops trusting one device. It will ask for the second factor at its next login. */
  revoke(id: string): Observable<void> {
    return this.http.delete<void>(API.trustedDevice(id));
  }

  /** Stops trusting every device, including this one. */
  revokeAll(): Observable<void> {
    return this.http.delete<void>(API.trustedDevices);
  }
}
