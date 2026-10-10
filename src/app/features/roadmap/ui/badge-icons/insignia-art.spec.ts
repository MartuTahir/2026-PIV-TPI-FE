import { describe, expect, it } from 'vitest';

import { insigniaArtOf } from './insignia-art';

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
