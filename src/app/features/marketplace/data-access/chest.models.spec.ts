import { describe, expect, it } from 'vitest';

import {
  CHEST_RARITIES,
  CHEST_RARITY_ORDER,
  DEFAULT_CHEST_RARITY_WEIGHTS,
  compareRarity,
  formatProbability,
  rarityRank,
  suggestRarity,
  toChestOrderStatusEvent,
} from './chest.models';

describe('Chest models constants & pure helpers', () => {
  describe('rarity order and rank', () => {
    it('defines the 4 rarities in ascending order', () => {
      expect(CHEST_RARITIES).toEqual(['COMMON', 'RARE', 'EPIC', 'LEGENDARY']);
      expect(CHEST_RARITY_ORDER).toEqual(CHEST_RARITIES);
    });

    it('returns the correct rank for each rarity', () => {
      expect(rarityRank('COMMON')).toBe(0);
      expect(rarityRank('RARE')).toBe(1);
      expect(rarityRank('EPIC')).toBe(2);
      expect(rarityRank('LEGENDARY')).toBe(3);
    });

    it('compares rarities hierarchically', () => {
      expect(compareRarity('COMMON', 'RARE')).toBeLessThan(0);
      expect(compareRarity('RARE', 'COMMON')).toBeGreaterThan(0);
      expect(compareRarity('EPIC', 'EPIC')).toBe(0);
      expect(compareRarity('COMMON', 'LEGENDARY')).toBeLessThan(0);
      expect(compareRarity('LEGENDARY', 'EPIC')).toBeGreaterThan(0);
    });

    it('has expected default rarity weights (60 / 25 / 12 / 3)', () => {
      expect(DEFAULT_CHEST_RARITY_WEIGHTS).toEqual({
        common: 60,
        rare: 25,
        epic: 12,
        legendary: 3,
      });
    });
  });

  describe('suggestRarity (DEC-031, DEC-032)', () => {
    const CHEST_PRICE = 100;

    it('suggests COMMON when item value is strictly less than chest price (< 1.0 ratio)', () => {
      expect(suggestRarity(0, CHEST_PRICE)).toBe('COMMON');
      expect(suggestRarity(50, CHEST_PRICE)).toBe('COMMON');
      expect(suggestRarity(99, CHEST_PRICE)).toBe('COMMON');
    });

    it('suggests RARE when ratio is between 1.0 and strictly less than 1.5', () => {
      expect(suggestRarity(100, CHEST_PRICE)).toBe('RARE');
      expect(suggestRarity(120, CHEST_PRICE)).toBe('RARE');
      expect(suggestRarity(149, CHEST_PRICE)).toBe('RARE');
    });

    it('suggests EPIC when ratio is between 1.5 and strictly less than 2.5', () => {
      expect(suggestRarity(150, CHEST_PRICE)).toBe('EPIC');
      expect(suggestRarity(200, CHEST_PRICE)).toBe('EPIC');
      expect(suggestRarity(249, CHEST_PRICE)).toBe('EPIC');
    });

    it('suggests LEGENDARY when ratio is 2.5 or greater', () => {
      expect(suggestRarity(250, CHEST_PRICE)).toBe('LEGENDARY');
      expect(suggestRarity(500, CHEST_PRICE)).toBe('LEGENDARY');
      expect(suggestRarity(1000, CHEST_PRICE)).toBe('LEGENDARY');
    });

    it('throws when chest price is zero or negative', () => {
      expect(() => suggestRarity(50, 0)).toThrow('Chest price must be positive');
      expect(() => suggestRarity(50, -10)).toThrow('Chest price must be positive');
    });
  });

  describe('formatProbability', () => {
    it('formats probabilities in Spanish locale (es-AR) by default', () => {
      expect(formatProbability(25)).toBe('25%');
      expect(formatProbability(12.5)).toBe('12,5%');
      expect(formatProbability(0.01)).toBe('0,01%');
      expect(formatProbability(100)).toBe('100%');
      expect(formatProbability(0)).toBe('0%');
    });

    it('formats probabilities in specified locale', () => {
      expect(formatProbability(12.5, 'en-US')).toBe('12.5%');
      expect(formatProbability(0.01, 'en-US')).toBe('0.01%');
    });

    it('parses numeric strings correctly', () => {
      expect(formatProbability('25')).toBe('25%');
      expect(formatProbability('12.50', 'en-US')).toBe('12.5%');
    });

    it('returns empty string for null, undefined, empty string, NaN, or negative values', () => {
      expect(formatProbability(null)).toBe('');
      expect(formatProbability(undefined)).toBe('');
      expect(formatProbability('')).toBe('');
      expect(formatProbability('invalid')).toBe('');
      expect(formatProbability(Number.NaN)).toBe('');
      expect(formatProbability(-5)).toBe('');
    });
  });

  describe('toChestOrderStatusEvent', () => {
    it('converts a confirmed chest order detail with drawn prize into a status event', () => {
      const event = toChestOrderStatusEvent({
        orderId: 42,
        courseId: 'COURSE_PROG4',
        coinPrice: 100,
        status: 'CONFIRMED',
        createdAt: '2026-10-26T12:00:00Z',
        chestId: 10,
        orderKind: 'CHEST',
        drawnPrize: {
          rewardId: 1,
          chestId: 10,
          chestName: 'Cofre Raro',
          rewardName: 'Escudo protector',
          rarity: 'RARE',
          itemType: 'SHIELD',
          itemValue: 120,
        },
      });

      expect(event).toEqual({
        orderId: '42',
        courseId: 'COURSE_PROG4',
        offerId: 0,
        status: 'CONFIRMED',
        createdAt: '2026-10-26T12:00:00Z',
        reason: undefined,
        message: undefined,
        orderKind: 'CHEST',
        chestId: 10,
        drawnPrize: {
          rewardId: 1,
          chestId: 10,
          chestName: 'Cofre Raro',
          rewardName: 'Escudo protector',
          rarity: 'RARE',
          itemType: 'SHIELD',
          itemValue: 120,
        },
        code: undefined,
      });
    });

    it('maps CREATED to PROCESSING and sets reason for insufficient funds', () => {
      const event = toChestOrderStatusEvent({
        orderId: '99',
        courseId: 'COURSE_1',
        coinPrice: 50,
        status: 'CREATED',
        createdAt: '2026-10-26T12:00:00Z',
      });
      expect(event.status).toBe('PROCESSING');

      const failedEvent = toChestOrderStatusEvent({
        orderId: '100',
        courseId: 'COURSE_1',
        coinPrice: 50,
        status: 'REJECTED_INSUFFICIENT_FUNDS',
        createdAt: '2026-10-26T12:00:00Z',
        failureReason: 'No tenés monedas',
      });
      expect(failedEvent.status).toBe('REJECTED_INSUFFICIENT_FUNDS');
      expect(failedEvent.reason).toBe('INSUFFICIENT_FUNDS');
      expect(failedEvent.message).toBe('No tenés monedas');
    });
  });
});
