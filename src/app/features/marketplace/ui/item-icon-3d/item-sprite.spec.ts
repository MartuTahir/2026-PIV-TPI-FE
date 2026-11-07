import { itemIconColorOf } from '../../data-access/item-icon';
import { itemSpriteMarkup, parsePixelRuns, tintRamp } from './item-sprite';

describe('item sprite colours', () => {
  it('reads a stored free tint in lower case and drops anything else to default', () => {
    expect(itemIconColorOf('#E03131')).toBe('#e03131');
    expect(itemIconColorOf('emerald')).toBe('emerald');
    expect(itemIconColorOf('#e03')).toBe('default');
    expect(itemIconColorOf('blue')).toBe('default');
    expect(itemIconColorOf(null)).toBe('default');
  });

  it('builds a five-step ramp, darkest first, around the picked colour', () => {
    const ramp = tintRamp('#e03131');
    expect(ramp.length).toBe(5);
    expect(ramp[2]).toBe('#e03131');
  });

  it('paints the sprite with the tint ramp and keeps its pixels', () => {
    const kit = parsePixelRuns(itemSpriteMarkup('shield', 2, 'default') ?? '');
    const tinted = parsePixelRuns(itemSpriteMarkup('shield', 2, '#e03131') ?? '');
    const ramp = tintRamp('#e03131');

    expect(tinted.length).toBe(kit.length);
    expect(tinted.some(run => ramp.includes(run.color))).toBe(true);
    expect(tinted.some(run => run.color === '#2a97cf')).toBe(false);
  });
});

describe('chest in a free tint', () => {
  it('turns the colours the azure palette changes to the tint, and keeps the rest', () => {
    const plain = itemSpriteMarkup('chest', 1, 'default') ?? '';
    const tinted = itemSpriteMarkup('chest', 1, '#22cc88') ?? '';
    expect(tinted).not.toBe(plain);
    expect(tinted).not.toBe(itemSpriteMarkup('chest', 1, 'azure') ?? '');
    // Same artwork: only fills change, never the shapes.
    expect(tinted.replace(/#[0-9a-f]{6}/gi, '')).toBe(plain.replace(/#[0-9a-f]{6}/gi, ''));
  });
});
