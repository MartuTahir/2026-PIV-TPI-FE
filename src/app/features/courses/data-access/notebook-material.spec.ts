import { describe, expect, it } from 'vitest';

import { materialSectionCandidates, sectionHolding } from './notebook-material';

const sections = [
  { id: 's1', title: 'Unidad 1' },
  { id: 's2', title: 'Unidad 2' },
  { id: 's3', title: 'unidad 1 ' },
];

describe('materialSectionCandidates', () => {
  it('reads only the sections titled as the unit, whatever the case and spaces', () => {
    expect(materialSectionCandidates(sections, 'Unidad 1')).toEqual(['s1', 's3']);
  });

  it('reads every section when the unit was renamed', () => {
    expect(materialSectionCandidates(sections, 'Unidad vieja')).toEqual(['s1', 's2', 's3']);
  });

  it('reads none for the material of the course itself', () => {
    expect(materialSectionCandidates(sections, null)).toEqual([]);
  });
});

describe('sectionHolding', () => {
  it('finds the section that holds the content', () => {
    expect(sectionHolding({ s1: [{ id: 'a' }], s2: [{ id: 'b' }, { id: 'c' }] }, 'c')).toBe('s2');
  });

  it('says none when no section holds it', () => {
    expect(sectionHolding({ s1: [{ id: 'a' }] }, 'z')).toBeNull();
    expect(sectionHolding({}, 'a')).toBeNull();
  });
});
