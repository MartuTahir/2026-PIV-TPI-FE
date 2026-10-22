import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ApiError, ProblemDetails } from '../../../../core/models/problem-details.model';
import { ToastService } from '../../../../core/services/toast.service';
import { TrustedDevice, TrustedDevicesApi } from '../../data-access/trusted-devices.api';
import { TrustedDevicesPanelComponent } from './trusted-devices-panel.component';

function problem(slug: string, status = 404): ApiError {
  const body = {
    type: `https://tpi.utn.frc/errors/${slug}`,
    title: slug,
    status,
    detail: '',
    instance: '',
    requestId: '',
  } as ProblemDetails;
  return new ApiError(body, slug as never);
}

const DEVICE: TrustedDevice = {
  id: 'd1',
  name: null,
  device: 'Windows',
  browser: 'Chrome',
  ipAddress: null,
  country: null,
  city: null,
  createdAt: '2026-10-01T10:00:00Z',
  lastUsedAt: '2026-10-02T10:00:00Z',
  current: true,
};

interface PanelInternals {
  list(): { items: TrustedDevice[] } | null;
  busy(): boolean;
  loadFailed(): boolean;
  reload(): void;
  revokeOne(device: TrustedDevice): void;
  rename(device: TrustedDevice, name: string | null): void;
  editingId: { set(id: string | null): void; (): string | null };
  renameBusy(): boolean;
  renameError(): string | null;
  revokeAll(): void;
}

describe('TrustedDevicesPanelComponent', () => {
  let fixture: ComponentFixture<TrustedDevicesPanelComponent>;
  let api: {
    list: ReturnType<typeof vi.fn>;
    revoke: ReturnType<typeof vi.fn>;
    revokeAll: ReturnType<typeof vi.fn>;
    rename: ReturnType<typeof vi.fn>;
  };
  let toast: Record<'success' | 'error' | 'warning', ReturnType<typeof vi.fn>>;

  const panel = (): PanelInternals => fixture.componentInstance as never;

  function create(): void {
    TestBed.configureTestingModule({
      providers: [
        provideSpanishI18n(),
        { provide: TrustedDevicesApi, useValue: api },
        { provide: ToastService, useValue: toast },
      ],
    });
    fixture = TestBed.createComponent(TrustedDevicesPanelComponent);
    fixture.detectChanges();
  }

  beforeEach(() => {
    TestBed.resetTestingModule();
    api = {
      list: vi.fn(() => of({ maxDevices: 5, trimmed: 0, items: [DEVICE] })),
      revoke: vi.fn(() => of(undefined)),
      revokeAll: vi.fn(() => of(undefined)),
      rename: vi.fn((id: string, name: string | null) => of({ ...DEVICE, id, name })),
    };
    toast = { success: vi.fn(), error: vi.fn(), warning: vi.fn() };
  });

  it('shows the card while the limit is above zero', () => {
    create();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('app-trusted-devices-card'),
    ).not.toBeNull();
  });

  it('hides the whole section when the administrator sets the limit to zero', () => {
    api.list.mockReturnValue(of({ maxDevices: 0, trimmed: 0, items: [] }));
    create();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('app-trusted-devices-card'),
    ).toBeNull();
  });

  it('loads the list on start', () => {
    create();

    expect(panel().list()?.items).toHaveLength(1);
    expect(panel().loadFailed()).toBe(false);
  });

  it('marks the first read as failed and retries on request', () => {
    api.list.mockReturnValueOnce(throwError(() => problem('service-unavailable', 503)));
    create();
    expect(panel().loadFailed()).toBe(true);

    panel().reload();

    expect(panel().loadFailed()).toBe(false);
    expect(panel().list()).not.toBeNull();
  });

  it('keeps the list when a later refresh fails', () => {
    create();
    api.list.mockReturnValueOnce(throwError(() => problem('service-unavailable', 503)));

    panel().reload();

    expect(panel().loadFailed()).toBe(false);
    expect(panel().list()?.items).toHaveLength(1);
  });

  it('revokes one device, confirms with a toast and reloads', () => {
    create();

    panel().revokeOne(DEVICE);

    expect(api.revoke).toHaveBeenCalledWith('d1');
    expect(toast.success).toHaveBeenCalledWith('Dispositivo revocado');
    expect(api.list).toHaveBeenCalledTimes(2);
    expect(panel().busy()).toBe(false);
  });

  it('revokes all devices, confirms with a toast and reloads', () => {
    create();

    panel().revokeAll();

    expect(api.revokeAll).toHaveBeenCalledOnce();
    expect(toast.success).toHaveBeenCalledWith('Dispositivos revocados');
    expect(api.list).toHaveBeenCalledTimes(2);
  });

  it('tells the person the device was already gone and reloads on a 404', () => {
    create();
    api.revoke.mockReturnValue(throwError(() => problem('trusted-device-not-found')));

    panel().revokeOne(DEVICE);

    expect(toast.warning).toHaveBeenCalledWith(expect.stringContaining('ya no estaba'));
    expect(toast.error).not.toHaveBeenCalled();
    expect(api.list).toHaveBeenCalledTimes(2);
  });

  it('shows an error toast and leaves the list intact on any other failure', () => {
    create();
    api.revokeAll.mockReturnValue(throwError(() => problem('service-unavailable', 503)));

    panel().revokeAll();

    expect(toast.error).toHaveBeenCalledOnce();
    expect(toast.success).not.toHaveBeenCalled();
    expect(api.list).toHaveBeenCalledTimes(1);
    expect(panel().list()?.items).toHaveLength(1);
    expect(panel().busy()).toBe(false);
  });

  it('renames a device, updates the row, closes the editor and confirms with a toast', () => {
    create();
    panel().editingId.set('d1');

    panel().rename(DEVICE, 'Notebook de casa');

    expect(api.rename).toHaveBeenCalledWith('d1', 'Notebook de casa');
    expect(panel().list()?.items[0]).toMatchObject({ id: 'd1', name: 'Notebook de casa' });
    expect(panel().editingId()).toBeNull();
    expect(panel().renameBusy()).toBe(false);
    expect(toast.success).toHaveBeenCalledWith('Nombre guardado');
    expect(api.list).toHaveBeenCalledTimes(1);
  });

  it('clears the name by sending null', () => {
    create();

    panel().rename(DEVICE, null);

    expect(api.rename).toHaveBeenCalledWith('d1', null);
  });

  it('keeps the editor open with an inline message on a validation error', () => {
    create();
    panel().editingId.set('d1');
    api.rename.mockReturnValue(throwError(() => problem('validation', 400)));

    panel().rename(DEVICE, 'x');

    expect(panel().editingId()).toBe('d1');
    expect(panel().renameError()).toBe('profile.trustedDevices.nameInvalid');
    expect(toast.error).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('warns and reloads when the device is gone', () => {
    create();
    panel().editingId.set('d1');
    api.rename.mockReturnValue(throwError(() => problem('trusted-device-not-found')));

    panel().rename(DEVICE, 'x');

    expect(toast.warning).toHaveBeenCalledWith(expect.stringContaining('ya no estaba'));
    expect(panel().editingId()).toBeNull();
    expect(api.list).toHaveBeenCalledTimes(2);
  });

  it('shows an error toast and leaves the row as it was on any other failure', () => {
    create();
    panel().editingId.set('d1');
    api.rename.mockReturnValue(throwError(() => problem('service-unavailable', 503)));

    panel().rename(DEVICE, 'x');

    expect(toast.error).toHaveBeenCalledOnce();
    expect(panel().list()?.items[0].name).toBeNull();
    expect(panel().editingId()).toBeNull();
    expect(panel().renameBusy()).toBe(false);
  });

  it('clears a previous validation message when it tries again', () => {
    create();
    api.rename.mockReturnValueOnce(throwError(() => problem('validation', 400)));
    panel().rename(DEVICE, 'x');
    expect(panel().renameError()).not.toBeNull();

    panel().rename(DEVICE, 'ok');

    expect(panel().renameError()).toBeNull();
  });
});
