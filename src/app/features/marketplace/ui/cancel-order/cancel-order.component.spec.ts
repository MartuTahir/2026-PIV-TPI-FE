import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { CancelOrderComponent } from './cancel-order.component';

describe('CancelOrderComponent', () => {
  let fixture: ComponentFixture<CancelOrderComponent>;
  let host: HTMLElement;
  let cancelledIds: (string | number)[];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CancelOrderComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();

    fixture = TestBed.createComponent(CancelOrderComponent);
    host = fixture.nativeElement as HTMLElement;
    cancelledIds = [];
    fixture.componentInstance.cancelConfirmed.subscribe(id => cancelledIds.push(id));

    fixture.componentRef.setInput('orderId', 'order-123');
    fixture.componentRef.setInput('cancellable', true);
    fixture.componentRef.setInput('cancelling', false);
    fixture.componentRef.setInput('notice', null);
    fixture.detectChanges();
  });

  it('renders Cancelar compra button when cancellable is true', () => {
    const button = host.querySelector('generic-button button') ?? host.querySelector('button');
    expect(button).not.toBeNull();
    expect(button?.textContent).toContain('Cancelar compra');
    expect(button?.hasAttribute('disabled')).toBe(false);
  });

  it('does not render Cancelar compra button when cancellable is false', () => {
    fixture.componentRef.setInput('cancellable', false);
    fixture.detectChanges();

    const trigger = host.querySelector('.cancel-trigger');
    expect(trigger).toBeNull();
  });

  it('disables button and shows Cancelando... while cancelling', () => {
    fixture.componentRef.setInput('cancelling', true);
    fixture.detectChanges();

    const button = host.querySelector('generic-button button') ?? host.querySelector('button');
    expect(button?.hasAttribute('disabled')).toBe(true);
    expect(host.textContent).toContain('Cancelando…');
  });

  function dialog(): HTMLElement | null {
    return host.querySelector('[role="dialog"]');
  }

  it('opens confirmation modal on trigger click', () => {
    expect(fixture.componentInstance.isConfirmOpen()).toBe(false);
    expect(dialog()).toBeNull();

    const button = host.querySelector('button');
    button?.click();
    fixture.detectChanges();

    expect(fixture.componentInstance.isConfirmOpen()).toBe(true);
    expect(dialog()).not.toBeNull();
    expect(host.textContent).toContain('¿Cancelar compra?');
    expect(host.textContent).toContain('Seguir con la compra');
    expect(host.textContent).toContain('Sí, cancelar');
  });

  it('closes modal without emitting when "Seguir con la compra" is clicked', () => {
    fixture.componentInstance.openConfirm();
    fixture.detectChanges();

    const buttons = Array.from(
      host.querySelectorAll('generic-modal generic-button button, generic-modal button'),
    );
    const keepButton = buttons.find(b => b.textContent?.includes('Seguir con la compra'));
    expect(keepButton).toBeDefined();

    keepButton?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    fixture.detectChanges();

    expect(cancelledIds).toEqual([]);
    expect(fixture.componentInstance.isConfirmOpen()).toBe(false);
    expect(dialog()).toBeNull();
  });

  it('emits orderId and closes modal when "Sí, cancelar" is confirmed', () => {
    fixture.componentInstance.openConfirm();
    fixture.detectChanges();

    const buttons = Array.from(
      host.querySelectorAll('generic-modal generic-button button, generic-modal button'),
    );
    const confirmButton = buttons.find(b => b.textContent?.includes('Sí, cancelar'));
    expect(confirmButton).toBeDefined();

    confirmButton?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    fixture.detectChanges();

    expect(cancelledIds).toEqual(['order-123']);
    expect(fixture.componentInstance.isConfirmOpen()).toBe(false);
    expect(dialog()).toBeNull();
  });

  it('renders notice in polite live region when notice input is set', () => {
    fixture.componentRef.setInput(
      'notice',
      'Ya no se puede cancelar: la compra se está confirmando',
    );
    fixture.detectChanges();

    const alert = host.querySelector('.cancel-notice[role="status"][aria-live="polite"]');
    expect(alert).not.toBeNull();
    expect(alert?.textContent).toContain('Ya no se puede cancelar: la compra se está confirmando');
  });
});
