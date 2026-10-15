import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { TotpSetup, TotpStatus } from '../../data-access/totp.api';
import { TotpCardComponent } from './totp-card.component';

const OFF: TotpStatus = { enabled: false, pending: false, recoveryCodesRemaining: 0 };
const ON: TotpStatus = { enabled: true, pending: false, recoveryCodesRemaining: 8 };
const SETUP: TotpSetup = { secret: 'JBSWY3DPEHPK3PXP', otpauthUri: 'otpauth://totp/x' };

describe('TotpCardComponent', () => {
  let fixture: ComponentFixture<TotpCardComponent>;
  let host: HTMLElement;

  function create(status: TotpStatus | null = OFF): void {
    TestBed.configureTestingModule({
      imports: [TotpCardComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(TotpCardComponent);
    fixture.componentRef.setInput('status', status);
    host = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  }

  function set(name: string, value: unknown): void {
    fixture.componentRef.setInput(name, value);
    fixture.detectChanges();
  }

  function button(label: string): HTMLButtonElement | undefined {
    return Array.from(host.querySelectorAll('button')).find(item =>
      item.textContent?.includes(label),
    );
  }

  function click(label: string): void {
    button(label)?.click();
    fixture.detectChanges();
  }

  afterEach(() => fixture?.destroy());

  it('says it is loading until the status arrives', () => {
    create(null);

    expect(host.textContent).toContain('Cargando');
    expect(button('Activar')).toBeUndefined();
  });

  it('offers to turn it on when it is off', () => {
    create();

    expect(host.textContent).toContain('Desactivada');
    expect(button('Activar')).toBeDefined();
    expect(button('Generar códigos nuevos')).toBeUndefined();
  });

  it('shows the state and the codes left when it is on', () => {
    create(ON);

    expect(host.textContent).toContain('Activada');
    expect(host.textContent).toContain('Códigos de recuperación disponibles: 8');
    expect(host.textContent).not.toContain('pocos códigos');
    expect(button('Generar códigos nuevos')).toBeDefined();
    expect(button('Desactivar')).toBeDefined();
  });

  it('warns when only a few recovery codes are left', () => {
    create({ ...ON, recoveryCodesRemaining: 2 });

    expect(host.textContent).toContain('pocos códigos de recuperación');
  });

  it('asks for the password first and emits it, then forgets it', () => {
    create();
    const submitted = vi.fn();
    fixture.componentInstance.setupSubmit.subscribe(submitted);
    click('Activar');
    expect(host.textContent).toContain('confirmá tu contraseña');
    expect(button('Siguiente')?.disabled).toBe(true);

    (fixture.componentInstance as never as { password: { set(v: string): void } }).password.set(
      'secret',
    );
    fixture.detectChanges();
    click('Siguiente');

    expect(submitted).toHaveBeenCalledExactlyOnceWith('secret');
  });

  it('shows the key as text once the setup answers, then asks for the first code', () => {
    create();
    click('Activar');

    set('setup', SETUP);
    expect(host.textContent).toContain('JBSWY3DPEHPK3PXP');
    expect(host.textContent).not.toContain('muestra la app');

    click('Ya la agregué');
    expect(host.textContent).toContain('muestra la app');
    expect(button('Confirmar')?.disabled).toBe(true);
  });

  it('sends the code of the app to confirm the setup', () => {
    create();
    const confirmed = vi.fn();
    fixture.componentInstance.confirmSubmit.subscribe(confirmed);
    click('Activar');
    set('setup', SETUP);
    click('Ya la agregué');

    (fixture.componentInstance as never as { submitCode(code: string): void }).submitCode('123456');

    expect(confirmed).toHaveBeenCalledExactlyOnceWith('123456');
  });

  it('does not send a code that is not complete', () => {
    create();
    const confirmed = vi.fn();
    fixture.componentInstance.confirmSubmit.subscribe(confirmed);
    click('Activar');

    (fixture.componentInstance as never as { submitCode(code: string): void }).submitCode('1234');

    expect(confirmed).not.toHaveBeenCalled();
  });

  it('shows the recovery codes once and only lets the person finish after saying they saved them', () => {
    create();
    const dismissed = vi.fn();
    fixture.componentInstance.dismissed.subscribe(dismissed);
    click('Activar');
    set('recoveryCodes', ['AAAAA-BBBBB', 'CCCCC-DDDDD']);

    expect(host.textContent).toContain('Guardá tus códigos de recuperación');
    expect(host.textContent).toContain('AAAAA-BBBBB');
    expect(button('Listo')?.disabled).toBe(true);

    (fixture.componentInstance as never as { saved: { set(v: boolean): void } }).saved.set(true);
    fixture.detectChanges();
    click('Listo');

    expect(dismissed).toHaveBeenCalledOnce();
  });

  it('asks only for a code to replace the recovery codes', () => {
    create(ON);
    const regenerate = vi.fn();
    const setup = vi.fn();
    fixture.componentInstance.regenerateSubmit.subscribe(regenerate);
    fixture.componentInstance.setupSubmit.subscribe(setup);

    click('Generar códigos nuevos');
    expect(host.textContent).toContain('dejan de funcionar');
    expect(host.textContent).not.toContain('confirmá tu contraseña');

    (fixture.componentInstance as never as { submitCode(code: string): void }).submitCode('654321');

    expect(regenerate).toHaveBeenCalledExactlyOnceWith('654321');
    expect(setup).not.toHaveBeenCalled();
  });

  it('asks for the password and a code to turn it off, and sends both', () => {
    create(ON);
    const disabled = vi.fn();
    fixture.componentInstance.disableSubmit.subscribe(disabled);
    click('Desactivar');
    expect(host.textContent).toContain('Desactivar la aplicación');
    const inner = fixture.componentInstance as never as {
      password: { set(v: string): void };
      code: { set(v: string): void };
      submitDisable(): void;
    };

    inner.password.set('secret');
    inner.code.set('12345');
    inner.submitDisable();
    expect(disabled).not.toHaveBeenCalled();

    inner.code.set('123456');
    inner.submitDisable();
    expect(disabled).toHaveBeenCalledExactlyOnceWith({ password: 'secret', code: '123456' });
  });

  it('shows the error the panel hands down inside the open panel', () => {
    create();
    click('Activar');

    set('error', 'La contraseña no es correcta.');

    expect(host.textContent).toContain('No pudimos continuar');
    expect(host.textContent).toContain('La contraseña no es correcta.');
  });

  it('closes the confirmation of turning it off once the status says it is off', () => {
    create(ON);
    click('Desactivar');
    expect(host.textContent).toContain('Desactivar la aplicación');

    set('status', OFF);

    expect(host.textContent).not.toContain('Desactivar la aplicación');
  });
});
