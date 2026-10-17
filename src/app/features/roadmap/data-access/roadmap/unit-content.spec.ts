import { firstValueFrom } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { InMemoryRoadmapAdapter } from './in-memory-roadmap.adapter';
import type {
  Activity,
  NodeDetail,
  NodeStatus,
  Progress,
  Roadmap,
  Section,
} from './roadmap.models';
import {
  contentNodeIdsOf,
  isUnitLocked,
  loadUnitContent,
  readingSummaryOf,
  UnitNotFoundError,
  unitNodeEntriesOf,
  type UnitNodeEntry,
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

    const progress = await firstValueFrom(adapter.getProgress(DEMO_STUDENT_ID, COURSE_SEED_ID));
    expect(isUnitLocked(unitNodeEntriesOf(section, progress, unit.nodes))).toBe(false);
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

    const progress = await firstValueFrom(adapter.getProgress(DEMO_STUDENT_ID, COURSE_SEED_ID));
    const entries = unitNodeEntriesOf(section, progress, unit.nodes);
    expect(entries.every(entry => entry.status === 'locked')).toBe(true);
    expect(isUnitLocked(entries)).toBe(true);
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
  });
});

describe('isUnitLocked (every node of the unit, not only content)', () => {
  const entry = (id: string, status: NodeStatus): UnitNodeEntry => ({
    id,
    type: 'practical-challenge',
    status,
    isMandatory: true,
  });

  it('is not locked while a single node can be entered', () => {
    expect(isUnitLocked([entry('a', 'locked'), entry('b', 'enabled')])).toBe(false);
  });

  it('is locked when every node is locked', () => {
    expect(isUnitLocked([entry('a', 'locked'), entry('b', 'locked')])).toBe(true);
  });

  it('also locks a unit with no content nodes, which the old check missed', () => {
    expect(isUnitLocked([entry('q-1', 'locked')])).toBe(true);
  });

  it('is not locked when the unit has no nodes', () => {
    expect(isUnitLocked([])).toBe(false);
  });
});

describe('unitNodeEntriesOf (HU-14)', () => {
  const act = (id: string, type: Activity['type']): Activity => ({
    id,
    name: `Name ${id}`,
    type,
    isMandatory: true,
    allowedRetries: 0,
    positionX: 0,
    positionY: 0,
  });
  const section: Section = {
    id: 's-1',
    name: 'Unit',
    xpThreshold: 0,
    order: 1,
    activities: [act('c-1', 'theory'), act('q-1', 'theoretical-challenge'), act('p-1', 'boss')],
  };
  const progress = (nodes: Progress['nodes']): Progress => ({
    studentId: 's',
    courseCohortId: 'c',
    xpTotal: 0,
    currentLives: 3,
    nodes,
  });

  it('lists every node of the unit, not only the content ones, in order', () => {
    const entries = unitNodeEntriesOf(section, progress([]), []);

    expect(entries.map(e => e.id)).toEqual(['c-1', 'q-1', 'p-1']);
  });

  it('keeps the reason of a locked node and never its title', () => {
    const entries = unitNodeEntriesOf(
      section,
      progress([{ nodeId: 'q-1', status: 'locked', blockReason: 'no_lives' }]),
      [],
    );

    expect(entries[1]).toMatchObject({ status: 'locked', blockReason: 'no_lives' });
    expect(entries[1].title).toBeUndefined();
  });

  it('falls back to unknown when a locked node arrives without reason or progress row', () => {
    const entries = unitNodeEntriesOf(section, progress([{ nodeId: 'q-1', status: 'locked' }]), []);

    expect(entries[1].blockReason).toBe('unknown');
    expect(entries[2]).toMatchObject({ status: 'locked', blockReason: 'unknown' });
  });

  it('gives enabled and completed nodes a title and no reason', () => {
    const entries = unitNodeEntriesOf(
      section,
      progress([
        { nodeId: 'c-1', status: 'completed' },
        { nodeId: 'q-1', status: 'enabled' },
      ]),
      [
        {
          id: 'c-1',
          status: 'unlocked',
          title: 'Read me',
          type: 'theory',
          isMandatory: true,
          readByMe: true,
        },
      ],
    );

    expect(entries[0]).toMatchObject({ status: 'completed', title: 'Read me', readByMe: true });
    expect(entries[1]).toMatchObject({ status: 'enabled', title: 'Name q-1' });
    expect(entries[0].blockReason).toBeUndefined();
    expect(entries[1].blockReason).toBeUndefined();
  });

  it('treats a content node as locked when its detail says so (HU-05 CA2)', () => {
    const entries = unitNodeEntriesOf(section, progress([{ nodeId: 'c-1', status: 'enabled' }]), [
      { id: 'c-1', status: 'locked' },
    ]);

    expect(entries[0]).toMatchObject({ status: 'locked', blockReason: 'unknown' });
    expect(entries[0].title).toBeUndefined();
  });

  it('keeps a content node visible when its progress row is momentarily missing (#536)', () => {
    // The progress resource reloading to empty, or the detail arriving first: the unlocked content
    // node must not flicker to locked and disappear until the row comes back.
    const entries = unitNodeEntriesOf(section, progress([]), [
      {
        id: 'c-1',
        status: 'unlocked',
        title: 'Read me',
        type: 'theory',
        isMandatory: true,
        readByMe: false,
      },
    ]);

    expect(entries[0]).toMatchObject({ status: 'enabled', title: 'Read me' });
    expect(entries[0].blockReason).toBeUndefined();
  });

  it('still locks a content node when progress says locked', () => {
    const entries = unitNodeEntriesOf(section, progress([{ nodeId: 'c-1', status: 'locked' }]), []);

    expect(entries[0]).toMatchObject({ status: 'locked' });
    expect(entries[0].title).toBeUndefined();
  });

  it('filters out temporal nodes when outside their date window', () => {
    const temporalSection: Section = {
      ...section,
      activities: [
        {
          id: 'exam-future',
          name: 'Future Exam',
          type: 'boss',
          isMandatory: true,
          allowedRetries: 1,
          positionX: 0,
          positionY: 0,
          startDate: '2026-12-01T00:00:00Z',
          endDate: '2026-12-05T00:00:00Z',
        },
        {
          id: 'exam-past',
          name: 'Past Exam',
          type: 'boss',
          isMandatory: true,
          allowedRetries: 1,
          positionX: 0,
          positionY: 0,
          startDate: '2026-01-01T00:00:00Z',
          endDate: '2026-01-05T00:00:00Z',
        },
        {
          id: 'exam-active',
          name: 'Active Exam',
          type: 'boss',
          isMandatory: true,
          allowedRetries: 1,
          positionX: 0,
          positionY: 0,
          startDate: '2026-06-01T00:00:00Z',
          endDate: '2026-06-10T00:00:00Z',
        },
      ],
    };

    const midDate = new Date('2026-06-05T12:00:00Z');
    const entries = unitNodeEntriesOf(
      temporalSection,
      progress([{ nodeId: 'exam-active', status: 'enabled' }]),
      [],
      midDate,
    );

    expect(entries.length).toBe(1);
    expect(entries[0].id).toBe('exam-active');
  });
});
