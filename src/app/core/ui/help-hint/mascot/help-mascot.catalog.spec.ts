import { PET_GLB } from '../../../../features/harbor/data-access/pet-catalog';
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

  it('does not take the names of Object.prototype for pets', () => {
    for (const name of ['constructor', 'toString', 'valueOf', 'hasOwnProperty', '__proto__']) {
      expect(petSpec(name)).toBeNull();
    }
  });

  describe('against the Harbor catalog', () => {
    const harbor = Object.entries(PET_GLB);

    it('has every pet of Harbor', () => {
      expect(harbor.map(([kind]) => kind).filter(kind => petSpec(kind) === null)).toEqual([]);
    });

    it('points each pet to the same model file', () => {
      const different = harbor
        .filter(([kind, glb]) => !petSpec(kind)?.url.endsWith('/' + glb.file))
        .map(([kind]) => kind);
      expect(different).toEqual([]);
    });

    it('moves each pet the same way (flying or on the ground)', () => {
      const different = harbor
        .filter(([kind, glb]) => petSpec(kind)?.type !== (glb.type === 'flying' ? 'fly' : 'ground'))
        .map(([kind]) => kind);
      expect(different).toEqual([]);
    });

    it('has nothing else than the chicken that Harbor does not have', () => {
      expect(drawablePets().filter(kind => !Object.hasOwn(PET_GLB, kind))).toEqual(['chicken']);
    });
  });

  it('draws nothing (and does not fail) for a pet without a model', () => {
    expect(petSpec('owl')).toBeNull();
    expect(petSpec('dog')).toBeNull();
    expect(petSpec('none')).toBeNull();
    expect(petSpec('')).toBeNull();
  });
});
