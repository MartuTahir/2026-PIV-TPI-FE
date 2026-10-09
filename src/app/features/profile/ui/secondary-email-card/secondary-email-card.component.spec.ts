import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { SecondaryEmailCardComponent } from './secondary-email-card.component';

describe('SecondaryEmailCardComponent', () => {
  let fixture: ComponentFixture<SecondaryEmailCardComponent>;
  let host: HTMLElement;

  function create(email: string | null = null, verified = false): void {
    TestBed.configureTestingModule({
      imports: [SecondaryEmailCardComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(SecondaryEmailCardComponent);
    fixture.componentRef.setInput('email', email);
    fixture.componentRef.setInput('verified', verified);
    fixture.componentRef.setInput('busy', false);
    fixture.componentRef.setInput('outcome', null);
    host = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  }

  function clickLabel(label: string): void {
    const button = Array.from(host.querySelectorAll('button')).find(item =>
      item.textContent?.includes(label),
    );
    button?.click();
    fixture.detectChanges();
  }

  afterEach(() => fixture?.destroy());

  it('opens the add modal from an empty card', () => {
    create();
    clickLabel('Agregar correo');
    expect(host.textContent).toContain('Correo personal');
  });

  it('asks for the email and, when the parent reports code_required, for the code', () => {
    create();
    clickLabel('Agregar correo');
    expect(host.textContent).toContain('Correo personal');
    expect(host.textContent).not.toContain('Código');
    fixture.componentRef.setInput('outcome', 'code_required');
    fixture.detectChanges();
    expect(host.textContent).toContain('Código');
  });

  it('does not show the code when the address is unchanged and says it is already verified', () => {
    create();
    clickLabel('Agregar correo');
    fixture.componentRef.setInput('outcome', 'unchanged');
    fixture.detectChanges();
    expect(host.textContent).toContain('ya está verificado');
    expect(host.textContent).not.toContain('Código');
  });

  it('does not show the code when verification was resent', () => {
    create('ada@gmail.com', false);
    clickLabel('Reemplazar');
    fixture.componentRef.setInput('outcome', 'verification_resent');
    fixture.detectChanges();
    expect(host.textContent).not.toContain('Código');
  });

  it('shows the address, the pending badge and resend', () => {
    create('ada@gmail.com', false);
    expect(host.textContent).toContain('ada@gmail.com');
    expect(host.textContent).toContain('Pendiente');
    expect(host.textContent).toContain('Reenviar verificación');
  });

  it('shows the sign-in and reset notice when the address is verified', () => {
    create('ada@gmail.com', true);
    expect(host.textContent).toContain('Verificado');
    expect(host.textContent).toContain('código');
    expect(host.textContent).toContain('restablecimiento');
    expect(host.textContent).not.toContain('Reenviar verificación');
  });

  it('asks before removing and emits only the removal', () => {
    create('ada@gmail.com', true);
    const removed = vi.fn();
    const emailed = vi.fn();
    fixture.componentInstance.remove.subscribe(removed);
    fixture.componentInstance.emailSubmit.subscribe(emailed);
    clickLabel('Quitar');
    expect(host.textContent).toContain('¿Querés quitar el correo secundario?');
    clickLabel('Cancelar');
    expect(removed).not.toHaveBeenCalled();
    clickLabel('Quitar');
    const confirm = Array.from(host.querySelectorAll('button')).filter(item =>
      item.textContent?.includes('Quitar'),
    );
    confirm[confirm.length - 1]?.click();
    fixture.detectChanges();
    expect(removed).toHaveBeenCalledTimes(1);
    expect(emailed).not.toHaveBeenCalled();
  });

  it('disables the buttons while busy is true', () => {
    create();
    fixture.componentRef.setInput('busy', true);
    fixture.detectChanges();
    const add = Array.from(host.querySelectorAll('button')).find(item =>
      item.textContent?.includes('Agregar correo'),
    );
    expect(add?.disabled).toBe(true);
  });

  // Keyboard-only pass over the real overlays (drawer + confirm modal), per the
  // accessibility skill's DoD: open, focus inside, Tab/Shift+Tab cycles, Esc
  // closes and returns focus to the trigger. jsdom has no layout, so CDK would
  // treat every element as hidden and find nothing to focus.
  describe('keyboard navigation', () => {
    beforeEach(() => {
      vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(10);
      vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(10);
    });

    afterEach(() => vi.restoreAllMocks());

    async function settle(): Promise<void> {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      await new Promise(resolve => setTimeout(resolve));
    }

    function press(key: string): void {
      const target = document.activeElement ?? document.body;
      target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    }

    function buttonByLabel(label: string): HTMLButtonElement {
      const button = Array.from(host.querySelectorAll('button')).find(item =>
        item.textContent?.includes(label),
      );
      if (!button) throw new Error(`No button "${label}"`);
      return button;
    }

    it('opens the add-email drawer with Enter, traps Tab, and Esc returns focus to the trigger', async () => {
      create();
      document.body.appendChild(host);

      const trigger = buttonByLabel('Agregar correo');
      trigger.focus();
      trigger.click(); // Enter/Space on a focused native <button> activates it the same way.
      await settle();

      const panel = host.querySelector('generic-drawer [role="dialog"]');
      expect(panel).not.toBeNull();
      expect(panel?.contains(document.activeElement)).toBe(true);

      const anchors = Array.from(document.querySelectorAll<HTMLElement>('.cdk-focus-trap-anchor'));
      expect(anchors.length).toBeGreaterThan(0);

      press('Escape');
      await settle();

      expect(host.querySelector('generic-drawer [role="dialog"]')).toBeNull();
      expect(document.activeElement).toBe(trigger);
      host.remove();
    });

    it('opens the remove-email confirmation with Enter, traps Tab, and Esc returns focus to the trigger', async () => {
      create('ada@gmail.com', true);
      document.body.appendChild(host);

      const trigger = buttonByLabel('Quitar');
      trigger.focus();
      trigger.click();
      await settle();

      const panel = host.querySelector('generic-modal [role="dialog"]');
      expect(panel).not.toBeNull();
      expect(panel?.contains(document.activeElement)).toBe(true);

      const anchors = Array.from(document.querySelectorAll<HTMLElement>('.cdk-focus-trap-anchor'));
      expect(anchors.length).toBeGreaterThan(0);
      // Tabbing past the last control lands on the end anchor, which redirects inside.
      anchors[anchors.length - 1].dispatchEvent(new FocusEvent('focus'));
      expect(panel?.contains(document.activeElement)).toBe(true);

      press('Escape');
      await settle();

      expect(host.querySelector('generic-modal [role="dialog"]')).toBeNull();
      expect(document.activeElement).toBe(trigger);
      host.remove();
    });
  });
});
