import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';

import {
  CARD_HEIGHT,
  CARD_WIDTH,
  blackjackTotal,
  clearCardTextureCache,
  createCard,
  dealTo,
  disposeCard,
  flip,
  highlight,
  parseFrenchCard,
  parseSpanishCard,
  pickCard,
  setFace,
} from './card-mesh';

describe('casino-3d card-mesh', () => {
  afterEach(() => {
    clearCardTextureCache();
  });

  describe('parseFrenchCard', () => {
    it('parses valid French cards matching BlackjackCard.java', () => {
      expect(parseFrenchCard('AS')).toEqual({
        deck: 'french',
        code: 'AS',
        rank: 'A',
        suit: 'S',
        displayRank: 'A',
        color: 'black',
        points: 1,
        isAce: true,
      });

      expect(parseFrenchCard('TD')).toEqual({
        deck: 'french',
        code: 'TD',
        rank: 'T',
        suit: 'D',
        displayRank: '10',
        color: 'red',
        points: 10,
        isAce: false,
      });

      expect(parseFrenchCard('7H')).toMatchObject({
        rank: '7',
        suit: 'H',
        displayRank: '7',
        color: 'red',
        points: 7,
      });

      expect(parseFrenchCard('qc')).toMatchObject({
        code: 'QC',
        rank: 'Q',
        suit: 'C',
        displayRank: 'Q',
        color: 'black',
        points: 10,
      });
    });

    it('rejects invalid French card codes', () => {
      expect(parseFrenchCard('')).toBeNull();
      expect(parseFrenchCard('1S')).toBeNull();
      expect(parseFrenchCard('10S')).toBeNull();
      expect(parseFrenchCard('7E')).toBeNull();
      expect(parseFrenchCard('XS')).toBeNull();
      expect(parseFrenchCard('AS ')).not.toBeNull(); // trimmed valid
    });
  });

  describe('parseSpanishCard', () => {
    it('parses all valid 40-card Spanish deck codes matching TrucoCard.java', () => {
      expect(parseSpanishCard('1E')).toEqual({
        deck: 'spanish',
        code: '1E',
        number: 1,
        suit: 'E',
        isFigure: false,
      });
      expect(parseSpanishCard('7O')).toEqual({
        deck: 'spanish',
        code: '7O',
        number: 7,
        suit: 'O',
        isFigure: false,
      });
      expect(parseSpanishCard('12B')).toEqual({
        deck: 'spanish',
        code: '12B',
        number: 12,
        suit: 'B',
        isFigure: true,
      });
      expect(parseSpanishCard('3c')).toEqual({
        deck: 'spanish',
        code: '3C',
        number: 3,
        suit: 'C',
        isFigure: false,
      });
    });

    it('rejects 8, 9, out-of-range numbers, and non-Spanish suits', () => {
      expect(parseSpanishCard('8E')).toBeNull();
      expect(parseSpanishCard('9O')).toBeNull();
      expect(parseSpanishCard('0B')).toBeNull();
      expect(parseSpanishCard('13C')).toBeNull();
      expect(parseSpanishCard('AS')).toBeNull();
      expect(parseSpanishCard('7H')).toBeNull();
      expect(parseSpanishCard('')).toBeNull();
    });

    it('covers exactly 40 unique cards across all four suits', () => {
      const suits = ['E', 'B', 'O', 'C'];
      const nums = [1, 2, 3, 4, 5, 6, 7, 10, 11, 12];
      let valid = 0;
      for (const s of suits) {
        for (const n of nums) {
          if (parseSpanishCard(`${n}${s}`)) valid++;
        }
      }
      expect(valid).toBe(40);
    });
  });

  describe('blackjackTotal', () => {
    it('computes empty, hard, soft, bust, and natural 21 totals', () => {
      expect(blackjackTotal([])).toEqual({ total: 0, soft: false, bust: false, blackjack: false });
      expect(blackjackTotal(['AS', 'KH'])).toEqual({
        total: 21,
        soft: true,
        bust: false,
        blackjack: true,
      });
      expect(blackjackTotal(['AS', '6D'])).toEqual({
        total: 17,
        soft: true,
        bust: false,
        blackjack: false,
      });
      expect(blackjackTotal(['AS', 'AD'])).toEqual({
        total: 12,
        soft: true,
        bust: false,
        blackjack: false,
      });
      expect(blackjackTotal(['AS', '6D', '8C'])).toEqual({
        total: 15,
        soft: false,
        bust: false,
        blackjack: false,
      });
      expect(blackjackTotal(['KS', 'QD', '2C'])).toEqual({
        total: 22,
        soft: false,
        bust: true,
        blackjack: false,
      });
      expect(blackjackTotal(['7H', '7D', '7S'])).toEqual({
        total: 21,
        soft: false,
        bust: false,
        blackjack: false,
      });
    });

    it('handles multiple aces without busting when possible', () => {
      expect(blackjackTotal(['AS', 'AH', 'AD', '8C'])).toEqual({
        total: 21,
        soft: true,
        bust: false,
        blackjack: false,
      });
      expect(blackjackTotal(['AS', 'AH', '9C', 'TS'])).toEqual({
        total: 21,
        soft: false,
        bust: false,
        blackjack: false,
      });
    });
  });

  describe('3D card helpers', () => {
    it('uses real poker proportions (63 x 88 mm ratio)', () => {
      expect(CARD_WIDTH / CARD_HEIGHT).toBeCloseTo(63 / 88, 3);
    });

    it('creates face-down cards for null code and updates face with setFace()', () => {
      const card = createCard(null, { deck: 'french' });
      expect(card.faceUp).toBe(false);
      expect(card.rotation.z).toBeCloseTo(Math.PI, 5);

      setFace(card, 'AS', 'french');
      expect(card.cardCode).toBe('AS');
      disposeCard(card);
    });

    it('toggles glow outline and vertical lift with highlight()', () => {
      const card = createCard('1E', { deck: 'spanish' });
      card.position.y = 0.01;

      highlight(card, true);
      expect(card.highlighted).toBe(true);
      expect(card.highlightMesh.visible).toBe(true);
      expect(card.position.y).toBeGreaterThan(0.01);

      highlight(card, false);
      expect(card.highlighted).toBe(false);
      expect(card.highlightMesh.visible).toBe(false);
      expect(card.position.y).toBeCloseTo(0.01, 5);
      disposeCard(card);
    });

    it('resolves flip() and dealTo() immediately under reducedMotion', async () => {
      const card = createCard(null, { deck: 'french' });
      await dealTo(
        card,
        { x: 2, y: 0.2, z: -1 },
        { x: 0, y: 0.01, z: 1.5 },
        { reducedMotion: true, flip: true, code: 'TD', targetRotationY: 0.25 },
      );

      expect(card.position.x).toBe(0);
      expect(card.position.z).toBe(1.5);
      expect(card.rotation.y).toBeCloseTo(0.25, 5);
      expect(card.faceUp).toBe(true);
      expect(card.cardCode).toBe('TD');

      await flip(card, { reducedMotion: true, faceUp: false });
      expect(card.faceUp).toBe(false);
      expect(card.rotation.z).toBeCloseTo(Math.PI, 5);
      disposeCard(card);
    });

    it('picks a card under the pointer with pickCard()', () => {
      const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 20);
      camera.position.set(0, 4, 0);
      camera.lookAt(0, 0, 0);
      camera.updateMatrixWorld();
      camera.updateProjectionMatrix();

      const card = createCard('7O', { deck: 'spanish' });
      card.position.set(0, 0, 0);
      card.updateMatrixWorld(true);

      const mockEl = {
        getBoundingClientRect: () => ({ left: 0, top: 0, width: 200, height: 200 }),
      } as HTMLElement;

      const hit = pickCard(
        { clientX: 100, clientY: 100, currentTarget: mockEl },
        camera,
        [card],
        mockEl,
      );
      expect(hit).toBe(card);

      const miss = pickCard(
        { clientX: 5, clientY: 5, currentTarget: mockEl },
        camera,
        [card],
        mockEl,
      );
      expect(miss).toBeNull();
      disposeCard(card);
    });
  });
});
