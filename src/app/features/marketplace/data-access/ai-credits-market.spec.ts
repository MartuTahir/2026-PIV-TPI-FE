import { HttpErrorResponse } from '@angular/common/http';

import { spanishI18n } from '../../../core/i18n/i18n-testing';
import { isAiCreditsSavedPaused } from '../pages/publish-offer-page/publish-offer-page.component';
import { toCatalogOfferView } from '../ui/catalog-offer/catalog-offer-view';
import { toShopOffer } from '../ui/catalog-offer/shop-offer-view';
import { CatalogOfferPublishRequest, CourseCatalogManageOffer } from './catalog-manage.models';
import { mapOffer } from './catalog-manage.service';
import { itemIconOf } from './item-icon';
import {
  MarketplaceOffer,
  isAiCreditsPoolEmpty,
  isMarketplaceOfferAvailable,
} from './marketplace.models';
import { describeOfferEffect } from './offer-effect.text';
import { OrderStatusEvent, isAwaitingAiCredits, isSettledOrder } from './order-status.models';
import { translateOrderStatus } from './order-status.text';
import { toOrderStatusEvent } from './student-orders.models';

const i18n = spanishI18n();

function aiOffer(overrides: Partial<MarketplaceOffer> = {}): MarketplaceOffer {
  return {
    id: 7,
    courseId: 'course-1',
    templateId: 'tpl-ai-credits',
    itemType: 'AI_CREDITS',
    name: 'Paquete de créditos',
    coinPrice: 250,
    limitedStock: false,
    configuration: { creditsQuantity: 50, packagesAvailable: 20 },
    ...overrides,
  };
}

function confirmed(overrides: Partial<OrderStatusEvent> = {}): OrderStatusEvent {
  return {
    orderId: '42',
    courseId: 'course-1',
    offerId: 7,
    status: 'CONFIRMED',
    createdAt: '2026-11-09',
    awaitsAiCredits: true,
    ...overrides,
  };
}

describe('AI credits in the Market (tpi-market B8)', () => {
  describe('storefront availability', () => {
    it('keeps an AI credits offer on sale while LLM has packages, or did not answer', () => {
      expect(isMarketplaceOfferAvailable(aiOffer())).toBe(true);
      expect(isMarketplaceOfferAvailable(aiOffer({ configuration: { creditsQuantity: 50 } }))).toBe(
        true,
      );
    });

    it('takes it off sale when the pool reports zero packages, and the card says why', () => {
      const empty = aiOffer({ configuration: { creditsQuantity: 50, packagesAvailable: 0 } });

      expect(isAiCreditsPoolEmpty(empty)).toBe(true);
      expect(isMarketplaceOfferAvailable(empty)).toBe(false);
      const shop = toShopOffer(i18n, empty, 1000);
      expect(shop.soldOut).toBe(true);
      expect(shop.view.stock.text).toBe('Sin créditos disponibles');
    });

    it('draws the kit AI token with its type name', () => {
      const shop = toShopOffer(i18n, aiOffer(), 1000);

      expect(shop.view.kind).toBe('ai-token');
      expect(shop.view.typeLabel).toBe('Créditos de IA');
      expect(itemIconOf('AI_CREDITS', { iconShape: 3 }).shape).toBe(1);
    });
  });

  describe('effect lines', () => {
    it('explains the package and what the credits are for', () => {
      const lines = describeOfferEffect(i18n, {
        itemType: 'AI_CREDITS',
        configuration: { creditsQuantity: 50 },
      });

      expect(lines.map(line => line.value)[0]).toBe('Un paquete de 50 créditos');
      expect(lines[1].label).toBe('Para qué sirven');
    });

    it('says nothing it does not know', () => {
      expect(describeOfferEffect(i18n, { itemType: 'AI_CREDITS', configuration: {} })).toEqual([]);
    });
  });

  describe('professor catalog', () => {
    const raw = {
      id: 9,
      courseId: 'course-1',
      templateId: 'tpl-ai-credits',
      itemType: 'AI_CREDITS' as const,
      name: 'Créditos x50',
      coinPrice: 250,
      unitsSold: 2,
      limitedStock: false,
      active: true,
      configuration: { effectSummary: 'Otorga 50 créditos' },
      creditsQuantity: 50,
      packagesAvailable: 3,
    };

    it('reads the package and the pool from the root of the answer', () => {
      const offer = mapOffer(raw);

      expect(offer.configuration).toEqual({ itemType: 'AI_CREDITS', creditsQuantity: 50 });
      expect(offer.packagesAvailable).toBe(3);
    });

    it('keeps an unknown pool unknown', () => {
      expect(mapOffer({ ...raw, packagesAvailable: null }).packagesAvailable).toBeUndefined();
    });

    it('tells the pool on the card only when it is tighter than the own stock', () => {
      const offer: CourseCatalogManageOffer = mapOffer(raw);

      expect(toCatalogOfferView(i18n, offer, 'ACTIVE').stock.text).toBe(
        'Quedan 3 paquetes en el cupo de IA',
      );
      expect(toCatalogOfferView(i18n, { ...offer, packagesAvailable: 0 }, 'ACTIVE').stock).toEqual({
        text: 'Sin créditos disponibles',
        urgent: true,
      });
      expect(
        toCatalogOfferView(
          i18n,
          { ...offer, totalStock: 5, availableStock: 2, packagesAvailable: 40 },
          'ACTIVE',
        ).stock.text,
      ).toBe('2 de 5 disponibles');
    });
  });

  describe('publication without a pool yet', () => {
    const payload = { itemType: 'AI_CREDITS' } as CatalogOfferPublishRequest;
    const inactive = new HttpErrorResponse({
      status: 409,
      error: { code: 'MARKET_OFFER_INACTIVE' },
    });

    it('is a saved, paused offer, never a failure to retry', () => {
      expect(isAiCreditsSavedPaused(payload, inactive)).toBe(true);
    });

    it('leaves other types and other answers to the usual error', () => {
      expect(isAiCreditsSavedPaused({ ...payload, itemType: 'LIFE' }, inactive)).toBe(false);
      expect(
        isAiCreditsSavedPaused(payload, new HttpErrorResponse({ status: 503, error: {} })),
      ).toBe(false);
    });
  });

  describe('order after the charge', () => {
    it('waits for LLM until the credits are delivered or given up', () => {
      expect(isAwaitingAiCredits(confirmed())).toBe(true);
      expect(isAwaitingAiCredits(confirmed({ aiCreditsDelivery: 'PENDING' }))).toBe(true);
      expect(isSettledOrder(confirmed({ aiCreditsDelivery: 'PENDING' }))).toBe(false);
      expect(isSettledOrder(confirmed({ aiCreditsDelivery: 'DELIVERED' }))).toBe(true);
      expect(isSettledOrder(confirmed({ aiCreditsDelivery: 'FAILED' }))).toBe(true);
      expect(isSettledOrder(confirmed({ awaitsAiCredits: false }))).toBe(true);
    });

    it('tells the student the credits are on their way', () => {
      const view = translateOrderStatus(i18n, confirmed({ aiCreditsDelivery: 'PENDING' }));

      expect(view?.busy).toBe(true);
      expect(view?.title).toBe('Estamos sumando tus créditos de IA');
    });

    it('never promises a refund when the delivery failed', () => {
      const view = translateOrderStatus(i18n, confirmed({ aiCreditsDelivery: 'FAILED' }));

      expect(view?.calloutTone).toBe('danger');
      expect(view?.detail).toContain('quedó para revisión');
      expect(view?.detail).not.toContain('devolvimos');
    });

    it('says nothing more once delivered, and the history points to the credits', () => {
      const delivered = confirmed({ aiCreditsDelivery: 'DELIVERED' });

      expect(translateOrderStatus(i18n, delivered)).toBeNull();
      expect(translateOrderStatus(i18n, delivered, true)?.detail).toBe(
        'Los créditos ya están en Mis créditos de IA.',
      );
    });

    it('explains an order refused because the pool ran out', () => {
      const view = translateOrderStatus(i18n, {
        ...confirmed(),
        status: 'REJECTED',
        reason: 'AI_CREDITS_UNAVAILABLE',
      });

      expect(view?.detail).toBe(
        'Ya no quedan créditos de IA disponibles en el curso. No se te cobró nada.',
      );
    });

    it('reads the delivery from the order detail', () => {
      const event = toOrderStatusEvent(
        {
          orderId: 42,
          offerId: 7,
          itemType: 'AI_CREDITS',
          coinPrice: 250,
          status: 'CONFIRMED',
          createdAt: '2026-11-09',
          aiCredits: { creditsQuantity: 50, deliveryStatus: 'PENDING' },
        },
        'course-1',
      );

      expect(event.awaitsAiCredits).toBe(true);
      expect(event.aiCreditsDelivery).toBe('PENDING');
    });
  });
});
