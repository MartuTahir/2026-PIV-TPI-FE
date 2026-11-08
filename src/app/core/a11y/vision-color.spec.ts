import { TestBed } from '@angular/core/testing';

import { KIT_CATEGORIES, colorBlindSafe, kitCategory } from './vision-color';
import { VisionColorPipe } from './vision-color.pipe';
import { VisionService } from './vision.service';

describe('colorBlindSafe', () => {
  it('maps each preset course color to a safe tone by hue', () => {
    expect(colorBlindSafe('#3A86FF')).toBe('var(--accent-primary-fill)'); // blue
    expect(colorBlindSafe('#9B5DE5')).toBe('var(--accent-primary-fill)'); // violet
    expect(colorBlindSafe('#00E5FF')).toBe('var(--accent-primary-fill)'); // cyan
    expect(colorBlindSafe('#2A9D8F')).toBe('var(--accent-success-fill)'); // teal
    expect(colorBlindSafe('#43AA8B')).toBe('var(--accent-success-fill)'); // green
    expect(colorBlindSafe('#E9C46A')).toBe('var(--accent-gold-fill)'); // yellow
    expect(colorBlindSafe('#F4A261')).toBe('var(--accent-gold-fill)'); // orange
    expect(colorBlindSafe('#E76F51')).toBe('var(--accent-danger-fill)'); // coral
    expect(colorBlindSafe('#F15BB5')).toBe('var(--accent-danger-fill)'); // pink
  });

  it('keeps grays, empty values and values that are not a hex color', () => {
    expect(colorBlindSafe('#6C757D')).toBe('#6C757D');
    expect(colorBlindSafe('')).toBeNull();
    expect(colorBlindSafe(null)).toBeNull();
    expect(colorBlindSafe('var(--tpi-secondary)')).toBe('var(--tpi-secondary)');
  });
});

describe('kitCategory', () => {
  afterEach(() => {
    document.documentElement.style.removeProperty('--category-1');
    document.documentElement.style.removeProperty('--category-2');
  });

  it('measures against the values the kit declares on the page, not only its own copy', () => {
    // The kit moved sky to a pink-like value: a pink pick now lands on category 1.
    document.documentElement.style.setProperty('--category-1', '#f15bb5');
    document.documentElement.style.setProperty('--category-2', '#38bdf8');
    expect(kitCategory('#F15BB5')).toContain('var(--category-1)');
  });

  it('keeps every kit category as itself', () => {
    for (const category of KIT_CATEGORIES) {
      expect(kitCategory(category.hex)).toContain(category.token);
    }
  });

  it('takes an older or pale color to the closest category', () => {
    expect(kitCategory('#3A86FF')).toContain('var(--category-1)'); // blue -> sky
    expect(kitCategory('#E9C46A')).toContain('var(--category-6)'); // yellow -> amber
    expect(kitCategory('#E8C8F8')).toContain('var(--category-8)'); // pale lilac -> purple
  });

  it('sends grays to the secondary text and leaves what is not a hex color', () => {
    expect(kitCategory('#6C757D')).toBe('var(--tpi-text-secondary)');
    expect(kitCategory('var(--tpi-primary)')).toBe('var(--tpi-primary)');
    expect(kitCategory('')).toBeNull();
  });
});

describe('VisionColorPipe', () => {
  beforeEach(() => localStorage.removeItem('tpi-vision'));
  afterEach(() => TestBed.inject(VisionService).set('default'));

  it('maps the color to the closest kit category, or a safe tone in color blind mode', () => {
    const pipe = TestBed.runInInjectionContext(() => new VisionColorPipe());
    const vision = TestBed.inject(VisionService);

    expect(pipe.transform('#43AA8B')).toContain('var(--category-7)');
    expect(pipe.transform('')).toBeNull();

    vision.set('colorblind');
    expect(pipe.transform('#43AA8B')).toBe('var(--accent-success-fill)');
  });
});
