import { describe, expect, it } from 'vitest';
import {
  unitWithZoneNodes,
  zoneOfNode,
  zonesOf,
  type Activity,
  type Section,
} from '../data-access/roadmap/roadmap.models';

function node(id: string): Activity {
  return {
    id,
    name: `Nodo ${id}`,
    type: 'theoretical-challenge',
    isMandatory: true,
    allowedRetries: 1,
    positionX: 0,
    positionY: 0,
  };
}

function zone(id: string, order: number, activities: Activity[]): Section {
  return { id, name: `Zona ${id}`, xpThreshold: 0, order, activities, parentSectionId: 'u1' };
}

/** A unit with its own node and two zones, the second one listed first to check the order. */
function unit(): Section {
  return {
    id: 'u1',
    name: 'Condicionales',
    xpThreshold: 0,
    order: 1,
    activities: [node('own')],
    subsections: [zone('z2', 2, [node('c1'), node('c2')]), zone('z1', 1, [node('b1')])],
  };
}

describe('zones of a unit (HU-58)', () => {
  it('lists the zones in their order among siblings', () => {
    expect(zonesOf(unit()).map(z => z.id)).toEqual(['z1', 'z2']);
  });

  it('has no zones when the backend sends none', () => {
    expect(zonesOf({ ...unit(), subsections: undefined })).toEqual([]);
  });

  it('counts the nodes of a unit with the ones of its zones, the unit first', () => {
    expect(unitWithZoneNodes(unit()).activities.map(a => a.id)).toEqual(['own', 'b1', 'c1', 'c2']);
  });

  it('gives back a unit without zones as it is', () => {
    const plain = { ...unit(), subsections: [] };

    expect(unitWithZoneNodes(plain)).toBe(plain);
  });

  it('finds the zone of a node and none for a node of the unit itself', () => {
    expect(zoneOfNode(unit(), 'c2')?.id).toBe('z2');
    expect(zoneOfNode(unit(), 'own')).toBeUndefined();
  });
});
