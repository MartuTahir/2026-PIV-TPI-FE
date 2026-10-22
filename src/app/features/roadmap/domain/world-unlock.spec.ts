import { describe, expect, it } from 'vitest';
import type { Connection, NodeProgress } from '../data-access/roadmap/roadmap.models';
import { worldUnlockOf, worldUnlockWithProgress, type WorldUnlockInput } from './world-unlock';

function edge(from: string, to: string): Connection {
  return { id: `${from}->${to}`, nodeOriginId: from, nodeDestinationId: to };
}

/**
 * A three-stretch world whose chests belong to the stretch they lead to: `<tower>-content`
 * is grouped with `<tower>`. Each test overrides only what it exercises.
 */
function world(overrides: Partial<WorldUnlockInput> = {}): WorldUnlockInput {
  const towerIds = overrides.towerIds ?? ['t1', 't2', 't3'];
  return {
    towerIds,
    connections: [],
    completed: new Set<string>(),
    stretchOf: (nodeId: string): string | undefined =>
      towerIds.includes(nodeId) ? nodeId : nodeId.replace('-content', ''),
    isStretchComplete: () => false,
    modeOf: () => 'AND',
    ...overrides,
  };
}

describe('worldUnlockOf', () => {
  describe('linear fallback (in-memory/mock worlds with no rule)', () => {
    it('reveals only the first stretch and anchors the frontier on the second', () => {
      const unlock = worldUnlockOf(world());

      expect([...unlock.open]).toEqual(['t1']);
      expect(unlock.frontier).toBe('t2');
    });

    it('opens the next stretch when the previous one is complete', () => {
      const unlock = worldUnlockOf(world({ isStretchComplete: (id: string) => id === 't1' }));

      expect([...unlock.open]).toEqual(['t1', 't2']);
      expect(unlock.frontier).toBe('t3');
    });

    it('opens every stretch and leaves no frontier when they are all complete', () => {
      const unlock = worldUnlockOf(world({ isStretchComplete: () => true }));

      expect([...unlock.open]).toEqual(['t1', 't2', 't3']);
      expect(unlock.frontier).toBeNull();
    });
  });

  describe('prerequisites (AND/OR)', () => {
    it('needs every prerequisite completed in AND mode', () => {
      const connections = [edge('t1', 't2'), edge('other', 't2')];

      const pending = worldUnlockOf(world({ connections, completed: new Set(['t1']) }));
      expect(pending.open.has('t2')).toBe(false);
      expect(pending.frontier).toBe('t2');

      const done = worldUnlockOf(world({ connections, completed: new Set(['t1', 'other']) }));
      expect(done.open.has('t2')).toBe(true);
    });

    it('needs only one prerequisite completed in OR mode', () => {
      const connections = [edge('t1', 't2'), edge('other', 't2')];
      const unlock = worldUnlockOf(
        world({
          connections,
          completed: new Set(['other']),
          modeOf: (id: string) => (id === 't2' ? 'OR' : 'AND'),
        }),
      );

      expect(unlock.open.has('t2')).toBe(true);
    });

    it('keeps the stretch locked in OR mode when no prerequisite is completed', () => {
      const connections = [edge('t1', 't2'), edge('other', 't2')];
      const unlock = worldUnlockOf(
        world({ connections, completed: new Set(['x']), modeOf: () => 'OR' }),
      );

      expect(unlock.open.has('t2')).toBe(false);
      expect(unlock.frontier).toBe('t2');
    });

    it('ignores a rule whose origin lives in the tower own stretch (its own chests)', () => {
      const connections = [edge('t1-content', 't1')];

      const unlock = worldUnlockOf(world({ connections }));

      // t1's content chest is revealed with t1, so requiring it never deadlocks the fog.
      expect(unlock.open.has('t1')).toBe(true);
      expect(unlock.frontier).toBe('t2');
    });

    it('counts a prerequisite from an earlier stretch as completed', () => {
      const connections = [edge('t1-content', 't2')];
      const unlock = worldUnlockOf(world({ connections, completed: new Set(['t1-content']) }));

      expect(unlock.open.has('t2')).toBe(true);
    });
  });

  describe('frontier', () => {
    it('is the first stretch in draw order that is still locked', () => {
      const connections = [edge('t1', 't2')];
      const unlock = worldUnlockOf(world({ connections }));

      expect([...unlock.open]).toEqual(['t1']);
      expect(unlock.frontier).toBe('t2');
    });

    it('moves along the draw order as the rules are satisfied', () => {
      const connections = [edge('t1', 't2'), edge('t2', 't3')];

      const first = worldUnlockOf(world({ connections }));
      expect([...first.open]).toEqual(['t1']);
      expect(first.frontier).toBe('t2');

      const second = worldUnlockOf(world({ connections, completed: new Set(['t1']) }));
      expect([...second.open]).toEqual(['t1', 't2']);
      expect(second.frontier).toBe('t3');

      const all = worldUnlockOf(world({ connections, completed: new Set(['t1', 't2']) }));
      expect(all.frontier).toBeNull();
    });

    it('has no frontier for a world without towers', () => {
      const unlock = worldUnlockOf(world({ towerIds: [] }));

      expect(unlock.open.size).toBe(0);
      expect(unlock.frontier).toBeNull();
    });
  });
});

describe('worldUnlockWithProgress (fog once the backend reported the nodes)', () => {
  const rows = (...list: NodeProgress[]): ReadonlyMap<string, NodeProgress> =>
    new Map(list.map(row => [row.nodeId, row]));
  const locked = (nodeId: string, blockReason: NodeProgress['blockReason']): NodeProgress => ({
    nodeId,
    status: 'locked',
    blockReason,
  });

  it('keeps a tower reachable when it is locked only for lives (the reported unit 2)', () => {
    // Unit 2: one challenge tower whose content chest feeds it; the student has 0 lives.
    const derived = { open: new Set(['t']), frontier: null };
    const fog = worldUnlockWithProgress(['t'], rows(locked('t', 'no_lives')), derived);

    expect(fog.open.has('t')).toBe(true);
    expect(fog.frontier).toBeNull();
  });

  it('keeps a tower reachable when it only waits for the mandatory reading', () => {
    const fog = worldUnlockWithProgress(['t'], rows(locked('t', 'content_not_read')), {
      open: new Set(),
      frontier: 't',
    });

    expect(fog.open.has('t')).toBe(true);
  });

  it('opens a tower that waits for a chest of its own stretch, as the derivation says', () => {
    // With lives, the same tower comes locked by its own chest: the chest must stay reachable.
    const derived = { open: new Set(['t']), frontier: null };
    const fog = worldUnlockWithProgress(['t'], rows(locked('t', 'prerequisite_pending')), derived);

    expect(fog.open.has('t')).toBe(true);
  });

  it('keeps the wall at a tower that waits for a node of another stretch', () => {
    const derived = { open: new Set(['t1']), frontier: 't2' };
    const fog = worldUnlockWithProgress(
      ['t1', 't2'],
      rows({ nodeId: 't1', status: 'enabled' }, locked('t2', 'prerequisite_pending')),
      derived,
    );

    expect([...fog.open]).toEqual(['t1']);
    expect(fog.frontier).toBe('t2');
  });

  it('keeps the wall for reasons that do close the place (switched off, not enrolled)', () => {
    const derived = { open: new Set(['t1', 't2']), frontier: null };
    const fog = worldUnlockWithProgress(
      ['t1', 't2'],
      rows(locked('t1', 'node_unavailable'), locked('t2', 'not_enrolled')),
      derived,
    );

    expect(fog.open.size).toBe(0);
    expect(fog.frontier).toBe('t1');
  });
});
