import { describe, expect, it } from 'vitest';
import { genSectionWorld, NB, WORLD_BIOMES } from './world-gen';
import type { Section } from './world-types';
import { toEditorBiome } from '../../ui/entity-editor-dialog/editor-mappers';

describe('reward chest area', () => {
  for (const biome of WORLD_BIOMES) {
    for (const seed of ['small', 'wide', 'portals']) {
      it(`reserves a connected, unobstructed area in ${biome} (${seed})`, () => {
        const section: Section = {
          id: seed,
          title: seed,
          description: '',
          order: 0,
          biome,
          modules:
            seed === 'small'
              ? []
              : Array.from({ length: 8 }, (_, i) => ({
                  id: `m${i}`,
                  title: `Module ${i}`,
                  description: '',
                  order: i,
                  iconKey: 'generic_sword',
                  attachments: [{ id: `a${i}`, title: 'Annex', type: 'document' }],
                })),
          portals:
            seed === 'portals'
              ? [
                  { id: 'back', title: 'Back', back: true },
                  { id: 'zone', title: 'Zone' },
                ]
              : [],
        };
        const layout = genSectionWorld(section, 'course');
        const area = layout.rewardChestArea!;
        expect(area).toBeDefined();
        expect(genSectionWorld(section, 'course').rewardChestArea).toEqual(area);
        const key = (t: { q: number; r: number }): string => `${t.q},${t.r}`;
        const reserved = new Set([...area.tiles, ...area.connection].map(key));
        const walk = new Set([...layout.tiles, ...layout.roads].map(key));
        const visited = new Set([key(layout.spawn)]);
        const queue = [layout.spawn];
        for (const t of queue) {
          for (const [dq, dr] of NB) {
            const next = { q: t.q + dq, r: t.r + dr };
            if (walk.has(key(next)) && !visited.has(key(next))) {
              visited.add(key(next));
              queue.push(next);
            }
          }
        }
        expect(visited.has(key(area.chest))).toBe(true);
        for (const tile of [
          ...layout.tiles,
          ...layout.roads,
          ...layout.modules,
          ...layout.attachments,
          ...(layout.portals ?? []),
          layout.castle,
        ]) {
          expect(visited.has(key(tile)), `unreachable ${biome} ${seed}: ${key(tile)}`).toBe(true);
        }
        expect(new Set(layout.roads.map(key)).size).toBe(layout.roads.length);
        const roadKeys = new Set(layout.roads.map(key));
        const roadVisited = new Set([key(layout.spawn)]);
        const roadQueue = [layout.spawn];
        for (const tile of roadQueue) {
          for (const [dq, dr] of NB) {
            const next = { q: tile.q + dq, r: tile.r + dr };
            if (roadKeys.has(key(next)) && !roadVisited.has(key(next))) {
              roadVisited.add(key(next));
              roadQueue.push(next);
            }
          }
        }
        expect(roadVisited.has(key(area.entry)), 'shore approach must have a road').toBe(true);
        expect(roadVisited.has(key(area.connection[0])), 'chest spur must join the road').toBe(
          true,
        );
        expect(area.tiles.length).toBe(7);
        for (const t of [...area.tiles, ...area.connection]) {
          expect(walk.has(key(t))).toBe(true);
        }
        for (const t of [
          ...layout.modules,
          ...layout.attachments,
          ...layout.decor,
          ...layout.ridge,
          ...(layout.portals ?? []),
          ...layout.npcs,
        ]) {
          expect(reserved.has(key(t))).toBe(false);
        }
        for (const prop of layout.decor) {
          for (const [dq, dr] of NB) {
            expect(reserved.has(key({ q: prop.q + dq, r: prop.r + dr }))).toBe(false);
          }
        }
      });
    }
  }
  it('covers the Sandstone catalogue alias through the existing meadow mapping', () => {
    expect(toEditorBiome('Sandstone')).toBe('meadow');
  });
  for (const biome of WORLD_BIOMES) {
    it(`preserves every walkable coordinate across varied ${biome} seeds`, () => {
      for (let seed = 0; seed < 25; seed++) {
        const layout = genSectionWorld(
          {
            id: `connectivity-${seed}`,
            title: '',
            description: '',
            order: 0,
            biome,
            modules: Array.from({ length: seed % 9 }, (_, i) => ({
              id: `m${i}`,
              title: '',
              description: '',
              order: i,
              iconKey: 'generic_sword',
              attachments: [],
            })),
            portals: Array.from({ length: seed % 5 }, (_, i) => ({
              id: `p${i}`,
              title: '',
              back: i === 0,
            })),
          },
          `course-${seed}`,
        );
        const key = (t: { q: number; r: number }): string => `${t.q},${t.r}`;
        const walk = new Set([...layout.tiles, ...layout.roads].map(key));
        const visited = new Set([key(layout.spawn)]);
        const queue = [layout.spawn];
        for (const tile of queue)
          for (const [dq, dr] of NB) {
            const next = { q: tile.q + dq, r: tile.r + dr };
            if (walk.has(key(next)) && !visited.has(key(next))) {
              visited.add(key(next));
              queue.push(next);
            }
          }
        expect(visited.size, `${biome}, seed ${seed}`).toBe(walk.size);
        expect(new Set(layout.roads.map(key)).size).toBe(layout.roads.length);
      }
    });
  }
});
