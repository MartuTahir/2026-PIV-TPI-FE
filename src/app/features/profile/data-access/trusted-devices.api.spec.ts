import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { caseConverterInterceptor } from '../../../core/interceptors/case-converter.interceptor';
import { TrustedDevice, TrustedDevicesApi, TrustedDevicesList } from './trusted-devices.api';

describe('TrustedDevicesApi', () => {
  let api: TrustedDevicesApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    api = TestBed.inject(TrustedDevicesApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('reads the list in camelCase', () => {
    let list: TrustedDevicesList | undefined;
    api.list().subscribe(value => (list = value));

    const req = http.expectOne('/api/users/auth/trusted-devices');
    expect(req.request.method).toBe('GET');
    req.flush({
      max_devices: 5,
      trimmed: 1,
      items: [
        {
          id: 'd1',
          device: 'Windows',
          browser: 'Chrome',
          ip_address: '10.0.0.1',
          country: 'AR',
          city: 'Córdoba',
          created_at: '2026-10-01T10:00:00Z',
          last_used_at: '2026-10-02T10:00:00Z',
          current: true,
        },
      ],
    });

    expect(list?.maxDevices).toBe(5);
    expect(list?.trimmed).toBe(1);
    expect(list?.items[0].ipAddress).toBe('10.0.0.1');
    expect(list?.items[0].lastUsedAt).toBe('2026-10-02T10:00:00Z');
  });

  it('renames a device with a PATCH and reads the updated item', () => {
    let item: TrustedDevice | undefined;
    api.rename('d1', 'Notebook de casa').subscribe(value => (item = value));

    const req = http.expectOne('/api/users/auth/trusted-devices/d1');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ name: 'Notebook de casa' });
    req.flush({ id: 'd1', name: 'Notebook de casa', last_used_at: '2026-10-02T10:00:00Z' });

    expect(item?.name).toBe('Notebook de casa');
    expect(item?.lastUsedAt).toBe('2026-10-02T10:00:00Z');
  });

  it('sends a null name to clear it', () => {
    api.rename('d1', null).subscribe();

    const req = http.expectOne('/api/users/auth/trusted-devices/d1');
    expect(req.request.body).toEqual({ name: null });
    req.flush({ id: 'd1', name: null });
  });

  it('revokes one device by id', () => {
    api.revoke('d1').subscribe();

    const req = http.expectOne('/api/users/auth/trusted-devices/d1');
    expect(req.request.method).toBe('DELETE');
    req.flush(null, { status: 204, statusText: 'No Content' });
  });

  it('revokes every device', () => {
    api.revokeAll().subscribe();

    const req = http.expectOne('/api/users/auth/trusted-devices');
    expect(req.request.method).toBe('DELETE');
    req.flush(null, { status: 204, statusText: 'No Content' });
  });
});
