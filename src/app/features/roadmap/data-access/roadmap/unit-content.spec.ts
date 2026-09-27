import { firstValueFrom } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { InMemoryRoadmapAdapter } from './in-memory-roadmap.adapter';
import type { NodeDetail, Roadmap } from './roadmap.models';
import {
  contentNodeIdsOf,
  isUnitLocked,
  loadUnitContent,
  readingSummaryOf,
  UnitNotFoundError,
} from './unit-content';
import { COURSE_SEED_ID, DEMO_STUDENT_ID } from '../mocks/seed';

describe('unit content (HU-05, T-05.4)', () => {
  let adapter: InMemoryRoadmapAdapter;
  let seed: Roadmap;

  beforeEach(async () => {
    localStorage.clear();
    adapter = new InMemoryRoadmapAdapter();
    seed = await firstValueFrom(adapter.getRoadmap(COURSE_SEED_ID));
  });

  afterEach(() => localStorage.clear());

  it('keeps only the content nodes of a unit, in their order', () => {
    const section = seed.sections[0];
    const theoryIds = section.activities.filter(a => a.type === 'theory').map(a => a.id);

    expect(contentNodeIdsOf(section)).toEqual(theoryIds);
    expect(theoryIds.length).toBeGreaterThan(0);
  });

  it('lists title, type and pending status in an unlocked unit (CA1, CA3)', async () => {
    const section = seed.sections[0];

    const unit = await firstValueFrom(loadUnitContent(adapter, COURSE_SEED_ID, section.id));

    expect(unit.unitName).toBe(section.name);
    expect(unit.nodes).toHaveLength(contentNodeIdsOf(section).length);
    const [first] = unit.nodes;
    expect(first.status).toBe('unlocked');
    expect(first.status === 'unlocked' && first.readByMe).toBe(false);
    expect(isUnitLocked(unit.nodes)).toBe(false);
  });

  it('lists a node as read once the student marked it', async () => {
    const section = seed.sections[0];
    const [nodeId] = contentNodeIdsOf(section);
    await firstValueFrom(adapter.markContentRead(DEMO_STUDENT_ID, COURSE_SEED_ID, nodeId));

    const unit = await firstValueFrom(loadUnitContent(adapter, COURSE_SEED_ID, section.id));

    const node = unit.nodes.find(n => n.id === nodeId);
    expect(node?.status === 'unlocked' && node.readByMe).toBe(true);
  });

  it('only reveals that the nodes exist in a locked unit, never their title (CA2)', async () => {
    const section = seed.sections[1];

    const unit = await firstValueFrom(loadUnitContent(adapter, COURSE_SEED_ID, section.id));

    expect(unit.nodes.length).toBeGreaterThan(0);
    expect(unit.nodes.every(n => n.status === 'locked')).toBe(true);
    expect(unit.nodes.some(n => 'title' in n)).toBe(false);
    expect(isUnitLocked(unit.nodes)).toBe(true);
  });

  it('fails with 404 when the unit is not in the roadmap', async () => {
    const error: unknown = await firstValueFrom(
      loadUnitContent(adapter, COURSE_SEED_ID, 'missing-unit'),
    ).catch((err: unknown) => err);

    expect(error).toBeInstanceOf(UnitNotFoundError);
    expect((error as UnitNotFoundError).status).toBe(404);
  });

  it('counts read nodes over the visible ones only', () => {
    const nodes: NodeDetail[] = [
      {
        id: 'a',
        status: 'unlocked',
        title: 'A',
        type: 'theory',
        isMandatory: true,
        readByMe: true,
      },
      {
        id: 'b',
        status: 'unlocked',
        title: 'B',
        type: 'theory',
        isMandatory: false,
        readByMe: false,
      },
      { id: 'c', status: 'locked' },
    ];

    expect(readingSummaryOf(nodes)).toEqual({ read: 1, available: 2 });
    expect(isUnitLocked(nodes)).toBe(false);
    expect(isUnitLocked([])).toBe(false);
  });
});
