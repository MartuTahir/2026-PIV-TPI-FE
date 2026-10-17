import { describe, expect, it } from 'vitest';

import { WORLD_BIOMES } from '../world-gen/world-gen';
import {
  biomeAccessory,
  cleanMentorName,
  DEFAULT_MENTOR_LOOK,
  MENTOR_COLORS,
  MENTOR_NAME_MAX_LENGTH,
  mentorAvatarConfig,
  sanitizeMentorLook,
} from './mentor-look';

describe('mentor look (T-69.2)', () => {
  describe('sanitizeMentorLook', () => {
    it('keeps the default when the course did not change the look', () => {
      expect(sanitizeMentorLook(null)).toBeNull();
      expect(sanitizeMentorLook(undefined)).toBeNull();
      expect(sanitizeMentorLook('short')).toBeNull();
    });

    it('keeps a look the teacher picked', () => {
      const look = { hair: 'bald', hairColor: '#1e1726', beard: false, beardColor: '#6b4226' };
      expect(sanitizeMentorLook(look)).toEqual(look);
    });

    it('accepts any valid color, not only the offered ones, and lower-cases it', () => {
      expect(sanitizeMentorLook({ hairColor: '#ABCDEF' })?.hairColor).toBe('#abcdef');
    });

    it("sends anything invalid back to Hernán's", () => {
      expect(
        sanitizeMentorLook({ hair: 'mohawk', hairColor: 'red', beard: 'yes', beardColor: '#12' }),
      ).toEqual(DEFAULT_MENTOR_LOOK);
    });

    it("fills the missing fields with Hernán's", () => {
      expect(sanitizeMentorLook({ beard: false })).toEqual({
        ...DEFAULT_MENTOR_LOOK,
        beard: false,
      });
    });
  });

  describe('mentorAvatarConfig', () => {
    it('is always the mage robe, whatever the hair and beard', () => {
      const config = mentorAvatarConfig({ ...DEFAULT_MENTOR_LOOK, hair: 'long' });
      expect([
        config.characterClass,
        config.headStyle,
        config.topStyle,
        config.pantsStyle,
        config.shoesStyle,
      ]).toEqual(['Mage', 'Mage', 'Mage', 'Mage', 'Mage']);
      expect(config.showCape).toBe(false);
    });

    it('maps short, long and bald to the knight cut, the mage hair and no hair', () => {
      expect(mentorAvatarConfig({ ...DEFAULT_MENTOR_LOOK, hair: 'short' }).hairStyle).toBe(
        'knight',
      );
      expect(mentorAvatarConfig({ ...DEFAULT_MENTOR_LOOK, hair: 'long' }).hairStyle).toBe('mage');
      expect(mentorAvatarConfig({ ...DEFAULT_MENTOR_LOOK, hair: 'bald' }).hairStyle).toBe('none');
    });

    it('a beard is short, and no beard is none; each part keeps its own color', () => {
      const look = { ...DEFAULT_MENTOR_LOOK, hairColor: '#1e1726', beardColor: '#f5f5f4' };
      const config = mentorAvatarConfig(look);
      expect(config.beardStyle).toBe('short');
      expect(config.hairColor).toBe('#1e1726');
      expect(config.beardColor).toBe('#f5f5f4');
      expect(mentorAvatarConfig({ ...look, beard: false }).beardStyle).toBe('none');
    });

    it('Hernán by default: short light-grey hair and a short light-grey beard', () => {
      const config = mentorAvatarConfig(DEFAULT_MENTOR_LOOK);
      expect(config.hairStyle).toBe('knight');
      expect(config.beardStyle).toBe('short');
      expect(config.hairColor).toBe('#d4d4d8');
      expect(config.beardColor).toBe('#d4d4d8');
    });

    it('outside a world (the editor preview) carries no accessory', () => {
      const config = mentorAvatarConfig(DEFAULT_MENTOR_LOOK);
      expect(config.backItem).toBe('none');
      expect(config.headItem).toBe('none');
      expect(config.pet).toBe('none');
      expect(config.rightHandItem).toBe('none');
      expect(config.leftHandItem).toBe('none');
    });

    it('in a world adds the biome accessory: a mate in the meadow, a bear hat in the snow', () => {
      expect(mentorAvatarConfig(DEFAULT_MENTOR_LOOK, 'meadow').rightHandItem).toBe(
        'mate_argentino',
      );
      expect(mentorAvatarConfig(DEFAULT_MENTOR_LOOK, 'snow').headItem).toBe('bear_hat');
      // The left hand always keeps the book
      expect(mentorAvatarConfig(DEFAULT_MENTOR_LOOK, 'desert').leftHandItem).toBe('none');
    });
  });

  describe('biomeAccessory', () => {
    it('every biome gives the guide something of its own', () => {
      for (const biome of WORLD_BIOMES) {
        const { config, props } = biomeAccessory(biome);
        expect(Object.keys(config).length + props.length, biome).toBeGreaterThan(0);
      }
    });

    it('the pirate island gives a cutlass and a parrot', () => {
      expect(biomeAccessory('pirate').props).toEqual(['cutlass', 'parrot']);
    });
  });

  it('offers grey shades and natural colors, all valid', () => {
    expect(MENTOR_COLORS.map(c => c.hex)).toContain(DEFAULT_MENTOR_LOOK.hairColor);
    expect(MENTOR_COLORS.every(c => /^#[0-9a-f]{6}$/.test(c.hex))).toBe(true);
    expect(MENTOR_COLORS.length).toBeGreaterThanOrEqual(8);
  });

  describe('cleanMentorName', () => {
    it('trims the name and treats blank as "keep Hernán"', () => {
      expect(cleanMentorName('  Marta ')).toBe('Marta');
      expect(cleanMentorName('   ')).toBeNull();
      expect(cleanMentorName(null)).toBeNull();
      expect(cleanMentorName(undefined)).toBeNull();
    });

    it('cuts the name at the backend limit', () => {
      expect(cleanMentorName('x'.repeat(MENTOR_NAME_MAX_LENGTH + 5))).toHaveLength(
        MENTOR_NAME_MAX_LENGTH,
      );
    });
  });
});
