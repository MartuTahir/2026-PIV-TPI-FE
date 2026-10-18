import { describe, expect, it } from 'vitest';

import { spanishI18n } from '../../../core/i18n/i18n-testing';
import { OrderStatus } from './order-status.models';
import { describePurchaseOutcome, PurchaseOutcome } from './purchase-outcome';

describe('describePurchaseOutcome', () => {
  const outcomeOf = (status: OrderStatus, reason?: string): PurchaseOutcome =>
    describePurchaseOutcome(
      spanishI18n(),
      { orderId: 'o-1', offerId: 7, courseId: 'c-1', status, reason, createdAt: '2026-10-06' },
      'Escudo Rúnico',
    );

  it('celebrates a confirmed order with the item name', () => {
    expect(outcomeOf('CONFIRMED')).toEqual({
      kind: 'success',
      title: '¡Compra exitosa!',
      detail: 'Escudo Rúnico ya está en tu inventario.',
    });
  });

  it('warns when the coins were charged without crediting the item', () => {
    const outcome = outcomeOf('SETTLED_UNCREDITED');

    expect(outcome.kind).toBe('warning');
    expect(outcome.title).toBe('No pudimos entregarte el ítem');
  });

  it('explains rejected, cancelled and expired orders as failures', () => {
    expect(outcomeOf('REJECTED_INSUFFICIENT_FUNDS', 'INSUFFICIENT_FUNDS')).toEqual({
      kind: 'failure',
      title: 'La compra fue rechazada',
      detail: 'No te alcanzan las monedas. No se te cobró nada.',
    });
    expect(outcomeOf('CANCELLED').kind).toBe('failure');
    expect(outcomeOf('EXPIRED').title).toBe('La reserva expiró');
  });
});
