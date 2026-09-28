import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { beforeEach, describe, expect, it } from 'vitest';

import { GenericBadge, GenericCallout } from '@2026-p4-fe/ui';

import { OrderStatusEvent } from '../../data-access/order-status.models';
import { OrderStatusComponent, describeOrderStatus } from './order-status.component';

const PROCESSING: OrderStatusEvent = {
  step: 2,
  status: 'PROCESSING',
  message: 'FUNDS_HELD_SUCCESSFULLY',
};

const CONFIRMED: OrderStatusEvent = {
  step: 4,
  status: 'CONFIRMED',
  message: 'PURCHASE_COMPLETED_SUCCESSFULLY',
  inventoryItemId: 'inv-8812',
};

function failed(reason?: string, message?: string): OrderStatusEvent {
  return { step: 2, status: 'FAILED', reason, message };
}

const GENERIC_FAILURE_DETAIL = 'No pudimos completar la compra. No se te cobró nada.';

describe('OrderStatusComponent', () => {
  let fixture: ComponentFixture<OrderStatusComponent>;
  let host: HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [OrderStatusComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(OrderStatusComponent);
    host = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  function show(event: OrderStatusEvent | null): void {
    fixture.componentRef.setInput('event', event);
    fixture.detectChanges();
  }

  function liveRegion(): HTMLElement | null {
    return host.querySelector<HTMLElement>('[aria-live="polite"]');
  }

  function text(): string {
    return host.textContent ?? '';
  }

  function calloutTone(): string | undefined {
    const callout = fixture.debugElement.query(By.directive(GenericCallout));
    return (callout?.componentInstance as GenericCallout | undefined)?.tone();
  }

  function badgeTone(): string | undefined {
    const badge = fixture.debugElement.query(By.directive(GenericBadge));
    return (badge?.componentInstance as GenericBadge | undefined)?.tone();
  }

  function spinner(): Element | null {
    return host.querySelector('generic-spinner');
  }

  it('shows a processing purchase with a cyan badge, callout and a spinner', () => {
    show(PROCESSING);

    expect(host.querySelector('generic-badge')?.textContent).toContain('En proceso');
    expect(host.querySelector('generic-callout')?.textContent).toContain('Compra en proceso');
    expect(text()).toContain('Tu compra está en proceso…');
    expect(badgeTone()).toBe('cyan');
    expect(calloutTone()).toBe('cyan');
    expect(spinner()).not.toBeNull();
  });

  it('shows a confirmed purchase in green without a spinner', () => {
    show(CONFIRMED);

    expect(host.querySelector('generic-badge')?.textContent).toContain('Confirmada');
    expect(text()).toContain('¡Compra confirmada!');
    expect(text()).toContain('El ítem ya está en tu inventario.');
    expect(badgeTone()).toBe('green');
    expect(calloutTone()).toBe('green');
    expect(spinner()).toBeNull();
  });

  it('explains a rejection caused by insufficient funds', () => {
    show(failed('INSUFFICIENT_FUNDS'));

    expect(host.querySelector('generic-badge')?.textContent).toContain('Rechazada');
    expect(text()).toContain('La compra fue rechazada');
    expect(text()).toContain('No te alcanzan las monedas. No se te cobró nada.');
    expect(badgeTone()).toBe('red');
    expect(calloutTone()).toBe('red');
    expect(spinner()).toBeNull();
  });

  it('explains a rejection where the item could not be delivered and the coins were released', () => {
    show(failed('ITEM_PROVISION_FAILED_FUNDS_RELEASED'));

    expect(text()).toContain('La compra fue rechazada');
    expect(text()).toContain('No se pudo entregar el ítem. Te devolvimos las monedas.');
    expect(calloutTone()).toBe('red');
  });

  it('falls back to a generic explanation for an unknown reason without leaking backend codes', () => {
    show(failed('SOMETHING_NEW', 'PURCHASE_REJECTED_BY_BANK'));

    expect(text()).toContain('La compra fue rechazada');
    expect(text()).toContain(GENERIC_FAILURE_DETAIL);
    expect(text()).not.toContain('SOMETHING_NEW');
    expect(text()).not.toContain('PURCHASE_REJECTED_BY_BANK');
    expect(calloutTone()).toBe('red');
  });

  it('falls back to a generic explanation when the rejection has no reason', () => {
    show(failed(undefined, 'PURCHASE_REJECTED_BY_BANK'));

    expect(text()).toContain(GENERIC_FAILURE_DETAIL);
    expect(text()).not.toContain('PURCHASE_REJECTED_BY_BANK');
  });

  it('never shows the backend message of a successful step', () => {
    show(PROCESSING);
    expect(text()).not.toContain('FUNDS_HELD_SUCCESSFULLY');

    show(CONFIRMED);
    expect(text()).not.toContain('PURCHASE_COMPLETED_SUCCESSFULLY');
    expect(text()).not.toContain('inv-8812');
  });

  it('keeps an empty live region while there is no order status', () => {
    show(null);

    const region = liveRegion();
    expect(region).not.toBeNull();
    expect(region?.textContent?.trim()).toBe('');
    expect(host.querySelector('generic-callout')).toBeNull();
    expect(host.querySelector('generic-badge')).toBeNull();
  });

  describe('accessibility', () => {
    it('announces status changes through the same atomic polite live region', () => {
      show(PROCESSING);
      const regionBefore = liveRegion();

      show(CONFIRMED);
      const regionAfter = liveRegion();

      expect(regionBefore).not.toBeNull();
      expect(regionAfter).toBe(regionBefore);
      expect(regionAfter?.getAttribute('aria-atomic')).toBe('true');
      expect(regionAfter?.textContent).toContain('¡Compra confirmada!');
      expect(regionAfter?.textContent).not.toContain('Compra en proceso');
    });

    it('keeps the live region from before the first status arrives', () => {
      const regionBefore = liveRegion();

      show(PROCESSING);

      expect(regionBefore).not.toBeNull();
      expect(liveRegion()).toBe(regionBefore);
      expect(regionBefore?.textContent).toContain('Compra en proceso');
    });

    it('hides the spinner status role from assistive technology', () => {
      show(PROCESSING);

      const spinnerStatus = host.querySelector('generic-spinner [role="status"]');
      const hiddenAncestor = spinnerStatus?.closest('[aria-hidden="true"]');

      expect(spinnerStatus).not.toBeNull();
      expect(hiddenAncestor).not.toBeNull();
      expect(host.contains(hiddenAncestor ?? null)).toBe(true);
    });

    it('announces the callout without repeating the badge label', () => {
      show(failed('INSUFFICIENT_FUNDS'));

      const region = liveRegion();
      const announced = Array.from(region?.querySelectorAll('*') ?? [])
        .filter(element => element.closest('[aria-hidden="true"]') !== null)
        .reduce(
          (visibleText, hidden) => visibleText.replace(hidden.textContent ?? '', ''),
          region?.textContent ?? '',
        );

      expect(host.querySelector('generic-badge')?.closest('[aria-hidden="true"]')).not.toBeNull();
      expect(announced).not.toContain('Rechazada');
      expect(announced).toContain('La compra fue rechazada');
      expect(announced).toContain('No te alcanzan las monedas. No se te cobró nada.');
    });

    it('exposes exactly one live region to assistive technology', () => {
      show(PROCESSING);

      const exposedRegions = Array.from(
        host.querySelectorAll('[aria-live], [role="status"], [role="alert"], [role="log"]'),
      ).filter(element => element.closest('[aria-hidden="true"]') === null);

      expect(exposedRegions).toHaveLength(1);
      expect(exposedRegions[0]).toBe(liveRegion());
    });
  });
});

describe('describeOrderStatus', () => {
  it('uses the specific reason texts and ignores the backend message', () => {
    expect(describeOrderStatus(failed('INSUFFICIENT_FUNDS', 'RAW_MESSAGE')).detail).toBe(
      'No te alcanzan las monedas. No se te cobró nada.',
    );
    expect(describeOrderStatus(failed('ITEM_PROVISION_FAILED_FUNDS_RELEASED')).detail).toBe(
      'No se pudo entregar el ítem. Te devolvimos las monedas.',
    );
  });

  it('only marks PROCESSING as busy', () => {
    expect(describeOrderStatus(PROCESSING).busy).toBe(true);
    expect(describeOrderStatus(CONFIRMED).busy).toBe(false);
    expect(describeOrderStatus(failed()).busy).toBe(false);
  });

  it('does not fall back to inherited object keys for unknown reasons', () => {
    expect(describeOrderStatus(failed('toString')).detail).toBe(GENERIC_FAILURE_DETAIL);
    expect(describeOrderStatus(failed('__proto__')).detail).toBe(GENERIC_FAILURE_DETAIL);
  });
});
