import { describe, expect, it } from 'vitest';
import { worldBackgroundAsset } from './world-background-assets';

describe('worldBackgroundAsset', () => {
  it('does not request decorative room backgrounds for worlds with their own sky', () => {
    expect(worldBackgroundAsset('space', 'tabletop')).toBeNull();
    expect(worldBackgroundAsset('space', 'arcade')).toBeNull();
    expect(worldBackgroundAsset('japan', 'tabletop')).toBeNull();
    expect(worldBackgroundAsset('pirate', 'arcade')).toBeNull();
  });

  it('requests only the selected room background for worlds that use one', () => {
    expect(worldBackgroundAsset('meadow', 'tabletop')).toBe(
      '/assets/roadmap/world/game_store_bg.jpg',
    );
    expect(worldBackgroundAsset('desert', 'arcade')).toBe('/assets/roadmap/world/arcade_bg.jpg');
  });
});
