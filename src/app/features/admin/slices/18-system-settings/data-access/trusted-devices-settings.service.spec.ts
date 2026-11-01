import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { SKIP_ERROR_TOAST } from '../../../../../core/http';
import { caseConverterInterceptor } from '../../../../../core/interceptors/case-converter.interceptor';
import { PARAMETERS_EDITED_IN_SETTINGS } from '../../01-parameters-catalog/data-access/global-parameter.model';
import {
  TRUSTED_DEVICES_PARAMETER_KEY,
  TrustedDevicesSettingsService,
  toTrustedDevicesSetting,
} from './trusted-devices-settings.service';

describe('TrustedDevicesSettingsService', () => {
  let service: TrustedDevicesSettingsService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    service = TestBed.inject(TrustedDevicesSettingsService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('is the PAR-27 parameter of Users (T01)', () => {
    expect(TRUSTED_DEVICES_PARAMETER_KEY).toBe('PAR-27');
  });

  it('is left out of the parameters catalog, which would list it twice', () => {
    expect(PARAMETERS_EDITED_IN_SETTINGS).toContain(TRUSTED_DEVICES_PARAMETER_KEY);
  });

  it('settingResource_parameterAnswer_readsTheDevices', async () => {
    // GIVEN
    const resource = TestBed.runInInjectionContext(() => service.settingResource());
    TestBed.tick();

    // WHEN
    const request = http.expectOne('/api/backoffice/parameters/PAR-27');
    // The settings screen shows a failed read beside the field, with a retry.
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    request.flush({
      key: 'PAR-27',
      name: 'Trusted devices',
      value: 5,
      version: 2,
      status: 'CONFIRMED',
      scope: 'ORGANIZATION',
      value_type: 'INTEGER',
      updated_at: '2026-10-20T10:00:00Z',
    });
    await TestBed.inject(ApplicationRef).whenStable();

    // THEN
    expect(resource.hasValue()).toBe(true);
    expect(resource.value()).toEqual({ devices: 5, scope: 'ORGANIZATION' });
  });

  it('settingResource_platformScope_keepsTheValueReadOnly', async () => {
    const resource = TestBed.runInInjectionContext(() => service.settingResource());
    TestBed.tick();

    http.expectOne('/api/backoffice/parameters/PAR-27').flush({
      key: 'PAR-27',
      value: 5,
      version: 2,
      scope: 'PLATFORM',
    });
    await TestBed.inject(ApplicationRef).whenStable();

    expect(resource.value()).toEqual({ devices: 5, scope: 'PLATFORM' });
  });

  it('settingResource_disabled_makesNoRequest', () => {
    // GIVEN / WHEN
    const resource = TestBed.runInInjectionContext(() => service.settingResource(() => false));
    TestBed.tick();

    // THEN
    http.expectNone('/api/backoffice/parameters/PAR-27');
    expect(resource.value()).toBeUndefined();
    resource.destroy();
  });

  it('settingResource_valueOutOfRange_endsInErrorInsteadOfShowingIt', async () => {
    // GIVEN
    const resource = TestBed.runInInjectionContext(() => service.settingResource());
    TestBed.tick();

    // WHEN
    http.expectOne('/api/backoffice/parameters/PAR-27').flush({
      key: 'PAR-27',
      value: 11,
      version: 2,
      scope: 'ORGANIZATION',
    });
    await TestBed.inject(ApplicationRef).whenStable();

    // THEN
    expect(resource.status()).toBe('error');
    expect(resource.hasValue()).toBe(false);
  });

  it('update_newValue_putsItWithAnIdempotencyKeyAndReturnsTheSentValue', () => {
    // GIVEN
    let result: unknown;

    // WHEN
    service.update(3, 'ORGANIZATION').subscribe(value => (result = value));
    const req = http.expectOne('/api/backoffice/parameters/PAR-27');
    req.flush({ key: 'PAR-27', value: 3, version: 3 });

    // THEN
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ value: 3, reason: '' });
    expect(req.request.headers.get('Idempotency-Key')).toBeTruthy();
    expect(result).toEqual({ devices: 3, scope: 'ORGANIZATION' });
  });

  it('update_unreadableSuccessBody_stillReportsTheSaveAsDone', () => {
    // GIVEN
    let result: unknown;
    let failure: unknown;

    // WHEN
    service.update(7, 'ORGANIZATION').subscribe({
      next: value => (result = value),
      error: (error: unknown) => (failure = error),
    });
    http.expectOne('/api/backoffice/parameters/PAR-27').flush('not json at all');

    // THEN
    expect(failure).toBeUndefined();
    expect(result).toEqual({ devices: 7, scope: 'ORGANIZATION' });
  });

  it('update_zero_sendsZeroToTurnTheFeatureOff', () => {
    // GIVEN
    let result: unknown;

    // WHEN
    service.update(0, 'ORGANIZATION').subscribe(value => (result = value));
    const req = http.expectOne('/api/backoffice/parameters/PAR-27');
    req.flush({ key: 'PAR-27', value: 0, version: 4 });

    // THEN
    expect(req.request.body).toEqual({ value: 0, reason: '' });
    expect(result).toEqual({ devices: 0, scope: 'ORGANIZATION' });
  });

  it('update_platformScope_doesNotWrite', () => {
    // GIVEN / WHEN
    let error: unknown;
    service.update(3, 'PLATFORM').subscribe({ error: (reason: unknown) => (error = reason) });

    // THEN
    expect(error).toBeTruthy();
    http.expectNone('/api/backoffice/parameters/PAR-27');
  });
});

describe('toTrustedDevicesSetting', () => {
  it.each([0, 1, 5, 10])('accepts %d devices', devices => {
    expect(
      toTrustedDevicesSetting({ key: 'PAR-27', value: devices, version: 1, scope: 'ORGANIZATION' }),
    ).toEqual({
      devices,
      scope: 'ORGANIZATION',
    });
  });

  it('preserves platform scope for the settings control', () => {
    expect(
      toTrustedDevicesSetting({ key: 'PAR-27', value: 5, version: 1, scope: 'PLATFORM' }),
    ).toEqual({
      devices: 5,
      scope: 'PLATFORM',
    });
  });

  it.each([
    ['below the range', { value: -1, scope: 'ORGANIZATION' }],
    ['above the range', { value: 11, scope: 'ORGANIZATION' }],
    ['a fraction', { value: 5.5, scope: 'ORGANIZATION' }],
    ['text', { value: '5', scope: 'ORGANIZATION' }],
    ['null', { value: null, scope: 'ORGANIZATION' }],
    ['a missing value', { version: 1, scope: 'ORGANIZATION' }],
    ['a body that is not an object', 'x'],
    ['an empty body', null],
  ])('rejects %s', (_label, raw) => {
    expect(() => toTrustedDevicesSetting(raw)).toThrow();
  });
});
