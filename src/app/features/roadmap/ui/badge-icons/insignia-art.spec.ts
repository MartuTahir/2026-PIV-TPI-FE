import { describe, expect, it } from 'vitest';

import { BADGE_ICONS } from './badge-icons';
import { GENERIC_ICONS } from './generic-icons';
import { insigniaArtOf, insigniaColorOf } from './insignia-art';

describe('insigniaArtOf', () => {
  it('maps a code to its UI kit art whatever the case the backend sends', () => {
    expect(insigniaArtOf('badge_level_up')).toBe('up');
    expect(insigniaArtOf('GENERIC_LIGHTNING')).toBe('bolt');
  });

  it('falls back to the shield for unknown or missing codes', () => {
    expect(insigniaArtOf('teacher_custom_icon')).toBe('shield');
    expect(insigniaArtOf(undefined)).toBe('shield');
  });
});

describe('insigniaColorOf', () => {
  it('tells apart badges sharing an art by their own color, as the catalog does', () => {
    const bronze = insigniaColorOf('BADGE_MILESTONE_XP_BRONZE');
    const silver = insigniaColorOf('badge_milestone_xp_silver');
    const gold = insigniaColorOf('badge_milestone_xp_gold');
    expect(insigniaArtOf('badge_milestone_xp_bronze')).toBe(
      insigniaArtOf('badge_milestone_xp_gold'),
    );
    expect(new Set([bronze, silver, gold]).size).toBe(3);
  });

  it('is the main fill of the badge pixel icon', () => {
    expect(insigniaColorOf('badge_milestone_xp_gold')).toBe(
      BADGE_ICONS['badge_milestone_xp_gold'].colors[2],
    );
    expect(insigniaColorOf('generic_star')).toBe(GENERIC_ICONS['generic_star'].colors[2]);
  });

  it('leaves the kit default for unknown or missing codes', () => {
    expect(insigniaColorOf('nope')).toBeUndefined();
    expect(insigniaColorOf(undefined)).toBeUndefined();
  });
});
