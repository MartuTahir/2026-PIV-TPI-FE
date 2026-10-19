import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { TrustedDevice, TrustedDevicesList } from '../../data-access/trusted-devices.api';
import { TrustedDevicesCardComponent } from './trusted-devices-card.component';

const device = (id: string, overrides: Partial<TrustedDevice> = {}): TrustedDevice => ({
  id,
  device: 'Windows',
  browser: 'Chrome',
  ipAddress: '10.0.0.1',
  country: 'Argentina',
  city: 'Córdoba',
  createdAt: '2026-10-01T10:00:00Z',
  lastUsedAt: '2026-10-02T10:00:00Z',
  current: false,
  ...overrides,
});

const LIST: TrustedDevicesList = {
  maxDevices: 5,
  trimmed: 0,
  items: [device('d1', { current: true }), device('d2', { device: 'Android', browser: 'Firefox' })],
};

describe('TrustedDevicesCardComponent', () => {
  let fixture: ComponentFixture<TrustedDevicesCardComponent>;
  let host: HTMLElement;

  function create(list: TrustedDevicesList | null, inputs: Record<string, unknown> = {}): void {
    TestBed.configureTestingModule({
      imports: [TrustedDevicesCardComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(TrustedDevicesCardComponent);
    fixture.componentRef.setInput('list', list);
    for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);
    host = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  }

  const button = (label: string): HTMLButtonElement | undefined =>
    Array.from(host.querySelectorAll('button')).find(item => item.textContent?.includes(label));

  const click = (label: string): void => {
    button(label)?.click();
    fixture.detectChanges();
  };

  const deviceButton = (index: number): HTMLButtonElement =>
    host.querySelectorAll<HTMLButtonElement>('.device button')[index];

  const confirmButton = (): HTMLButtonElement =>
    Array.from(host.querySelectorAll<HTMLButtonElement>('.confirm-actions button')).at(-1)!;

  beforeEach(() => {
    TestBed.resetTestingModule();
  });

  it('shows a spinner while the first read is pending', () => {
    create(null);

    expect(host.querySelector('generic-spinner')).not.toBeNull();
    expect(host.querySelector('[aria-busy="true"]')).not.toBeNull();
  });

  it('offers a retry when the first read failed', () => {
    create(null, { loadFailed: true });
    const retry = vi.fn();
    fixture.componentInstance.retry.subscribe(retry);

    click('Reintentar');

    expect(host.textContent).toContain('No pudimos cargar tus dispositivos');
    expect(retry).toHaveBeenCalledOnce();
  });

  it('lists the devices, marks this one and states the maximum', () => {
    create(LIST);

    expect(host.querySelectorAll('.device')).toHaveLength(2);
    expect(host.textContent).toContain('Este dispositivo');
    expect(host.textContent).toContain('Android · Firefox');
    expect(host.textContent).toContain('Máximo 5 dispositivos');
    expect(host.querySelector('time')?.getAttribute('datetime')).toBe('2026-10-02T10:00:00Z');
  });

  it('shows the empty state and disables revoking all when there are no devices', () => {
    create({ maxDevices: 5, trimmed: 0, items: [] });

    expect(host.querySelector('generic-empty-state')).not.toBeNull();
    expect(button('Revocar todos')?.disabled).toBe(true);
  });

  it('says the administrator turned the function off', () => {
    create({ maxDevices: 0, trimmed: 0, items: [] });

    expect(host.textContent).toContain('desactivada por el administrador');
    expect(host.textContent).not.toContain('Máximo');
  });

  it('explains how many old devices were removed when the maximum went down', () => {
    create({ maxDevices: 2, trimmed: 3, items: LIST.items });

    expect(host.textContent).toContain('Se quitaron 3 dispositivos antiguos');
    expect(host.textContent).toContain('ahora es 2');
  });

  it('asks before revoking one device and emits only after confirming', () => {
    create(LIST);
    const revoked = vi.fn();
    fixture.componentInstance.revokeOne.subscribe(revoked);

    deviceButton(1).click();
    fixture.detectChanges();

    expect(revoked).not.toHaveBeenCalled();
    expect(host.textContent).toContain('¿Revocar este dispositivo?');
    expect(host.textContent).toContain('Android · Firefox');

    click('Cancelar');
    expect(revoked).not.toHaveBeenCalled();

    deviceButton(1).click();
    fixture.detectChanges();
    confirmButton().click();
    fixture.detectChanges();

    expect(revoked).toHaveBeenCalledWith(expect.objectContaining({ id: 'd2' }));
  });

  it('asks before revoking all, counting them and including this device', () => {
    create(LIST);
    const revokedAll = vi.fn();
    fixture.componentInstance.revokeAll.subscribe(revokedAll);

    click('Revocar todos');

    expect(revokedAll).not.toHaveBeenCalled();
    expect(host.textContent).toContain('¿Revocar todos los dispositivos?');
    expect(host.textContent).toContain('2 dispositivos de confianza, incluido este equipo');

    confirmButton().click();
    fixture.detectChanges();

    expect(revokedAll).toHaveBeenCalledOnce();
  });

  it('warns that revoking this device also asks for the code here', () => {
    create(LIST);

    deviceButton(0).click();
    fixture.detectChanges();
    expect(host.textContent).toContain('Es el dispositivo que estás usando ahora');

    click('Cancelar');
    deviceButton(1).click();
    fixture.detectChanges();
    expect(host.textContent).not.toContain('Es el dispositivo que estás usando ahora');
  });

  it('uses the singular when one device is trimmed or the only one is revoked', () => {
    create({ maxDevices: 1, trimmed: 1, items: [device('d1', { current: true })] });
    expect(host.textContent).toContain('Se quitó 1 dispositivo antiguo');

    click('Revocar todos');
    expect(host.textContent).toContain('tu único dispositivo de confianza');
  });

  it('blocks revoking while a request is running', () => {
    create(LIST, { busy: true });

    expect(button('Revocar todos')?.disabled).toBe(true);
    expect(deviceButton(0).disabled).toBe(true);
  });
});
