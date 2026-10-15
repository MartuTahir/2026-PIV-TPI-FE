import { drawablePets, petSpec } from './help-mascot.catalog';

describe('help mascot catalog', () => {
  it('has the 18 Harbor models plus the chicken', () => {
    expect(drawablePets().length).toBe(19);
  });

  it('points every model to the Harbor assets folder', () => {
    for (const kind of drawablePets()) {
      expect(petSpec(kind)!.url).toMatch(/^assets\/harbor\/(mascotas|cosmetics)\//);
    }
  });

  it('knows which pets fly and which stand', () => {
    const flying = ['ovni', 'drone', 'ghost', 'demon', 'bat', 'alpaking', 'dragon'];
    for (const kind of drawablePets()) {
      expect(petSpec(kind)!.type).toBe(flying.includes(kind) ? 'fly' : 'ground');
    }
  });

  it('draws nothing (and does not fail) for a pet without a model', () => {
    expect(petSpec('owl')).toBeNull();
    expect(petSpec('dog')).toBeNull();
    expect(petSpec('none')).toBeNull();
    expect(petSpec('')).toBeNull();
  });
});
