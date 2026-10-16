import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  SystemSetting,
  SystemSettingsService,
} from '../../../../../../core/config/system-settings';
import {
  SystemSettingsStub,
  createSystemSettingsStub,
} from '../../../../../../core/config/system-settings/system-settings.testing';
import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { ToastService } from '../../../../../../core/services/toast.service';

import { SystemSettingsPageComponent, saveErrorKey } from './system-settings-page.component';

describe('SystemSettingsPageComponent', () => {
  let fixture: ComponentFixture<SystemSettingsPageComponent>;
  let settings: SystemSettingsStub;
  let toast: {
    success: ReturnType<typeof vi.fn>;
    warning: ReturnType<typeof vi.fn>;
    error: ReturnType<typeof vi.fn>;
  };
  let element: HTMLElement;

  beforeEach(() => {
    settings = createSystemSettingsStub();
    toast = { success: vi.fn(), warning: vi.fn(), error: vi.fn() };
    TestBed.configureTestingModule({
      imports: [SystemSettingsPageComponent],
      providers: [
        provideSpanishI18n(),
        { provide: SystemSettingsService, useValue: settings },
        { provide: ToastService, useValue: toast },
      ],
    });
    fixture = TestBed.createComponent(SystemSettingsPageComponent);
    element = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  const selects = (): HTMLSelectElement[] => Array.from(element.querySelectorAll('select'));
  const inputs = (): HTMLInputElement[] => Array.from(element.querySelectorAll('input'));
  const button = (text: string): HTMLButtonElement =>
    Array.from(element.querySelectorAll('button')).find(b => b.textContent?.includes(text))!;

  const choose = (select: HTMLSelectElement, value: string): void => {
    select.value = value;
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  };
  const type = (input: HTMLInputElement, value: string): void => {
    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };
  const submit = async (): Promise<void> => {
    element.querySelector('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };

  it('shows a spinner while the settings load', () => {
    settings.isLoaded.set(false);
    settings.isLoading.set(true);
    fixture.detectChanges();

    expect(element.querySelector('form')).toBeNull();
    expect(element.querySelector('[aria-busy="true"]')).not.toBeNull();
  });

  it('offers to retry when the settings could not be loaded', () => {
    const reload = vi.spyOn(settings, 'reload');
    settings.isLoaded.set(false);
    settings.hasLoadError.set(true);
    fixture.detectChanges();

    expect(element.textContent).toContain('No se pudo cargar la configuración');
    button('Reintentar').click();
    expect(reload).toHaveBeenCalled();
  });

  it('shows the saved settings with live previews and nothing to save', () => {
    expect(selects().map(select => select.value)).toEqual([
      'es',
      'America/Argentina/Cordoba',
      'es-AR',
      'dd/MM/yyyy HH:mm',
    ]);
    expect(inputs().map(input => input.value)).toEqual(['7', '30', '180']);
    expect(element.textContent).toContain('Así se verá: 25/10/2026 14:45');
    expect(element.textContent).toContain('Así se verá: 1.234.567,89');
    expect(button('Guardar cambios').disabled).toBe(true);
  });

  it('updates the preview as soon as another format is chosen', () => {
    choose(selects()[3], 'yyyy-MM-dd HH:mm');

    expect(element.textContent).toContain('Así se verá: 2026-10-25 14:45');
    expect(button('Guardar cambios').disabled).toBe(false);
  });

  it('saves only the changed settings and confirms it', async () => {
    const update = vi.spyOn(settings, 'update');
    choose(selects()[0], 'en');
    type(inputs()[1], '14');

    await submit();

    expect(update.mock.calls).toEqual([
      ['SYS-01', 'en'],
      ['SYS-05', { minDays: 7, defaultDays: 14, maxDays: 180 }],
    ]);
    expect(toast.success).toHaveBeenCalledWith(
      'Configuración guardada',
      'Los cambios ya se aplican en toda la plataforma.',
    );
    expect(button('Guardar cambios').disabled).toBe(true);
  });

  it('blocks the save and points at the field when the limits are out of order', async () => {
    const update = vi.spyOn(settings, 'update');
    type(inputs()[1], '200');

    await submit();

    expect(update).not.toHaveBeenCalled();
    expect(element.textContent).toContain(
      'El período por defecto no puede ser mayor que el máximo.',
    );
    expect(inputs()[1].getAttribute('aria-invalid')).toBe('true');
  });

  it('keeps a rejected value next to its error while applying the others', async () => {
    const applied = settings.update.bind(settings);
    settings.update = (key, value): Observable<SystemSetting> =>
      key === 'SYS-02'
        ? throwError(() => new HttpErrorResponse({ status: 400 }))
        : applied(key, value);
    choose(selects()[0], 'en');
    choose(selects()[1], 'UTC');

    await submit();

    expect(settings.settings().language).toBe('en');
    expect(selects()[1].value).toBe('UTC');
    expect(selects()[1].getAttribute('aria-invalid')).toBe('true');
    expect(element.textContent).toContain('El servidor no aceptó este valor.');
    expect(toast.warning).toHaveBeenCalled();
  });

  it('discards the changes back to the saved settings', () => {
    choose(selects()[0], 'en');
    button('Descartar cambios').click();
    fixture.detectChanges();

    expect(selects()[0].value).toBe('es');
    expect(button('Guardar cambios').disabled).toBe(true);
  });

  it('maps each failed save to the message the admin can act on', () => {
    expect(saveErrorKey(new HttpErrorResponse({ status: 400 }))).toBe(
      'admin.settings.errors.rejected',
    );
    expect(saveErrorKey(new HttpErrorResponse({ status: 403 }))).toBe(
      'admin.settings.errors.forbidden',
    );
    expect(saveErrorKey(new HttpErrorResponse({ status: 0 }))).toBe(
      'admin.settings.errors.network',
    );
    expect(saveErrorKey(new Error('boom'))).toBe('admin.settings.errors.unexpected');
  });
});
