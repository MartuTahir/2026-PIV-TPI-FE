import { describe, expect, it } from 'vitest';
import type {
  Activity,
  Connection,
  Progress,
  Roadmap,
  Section,
} from '../data-access/roadmap/roadmap.models';
import {
  blockReasonOf,
  firstUnitWarnings,
  nodesThatWouldCloseCycle,
  prerequisitesOf,
} from './unlock-rules';

function edge(from: string, to: string): Connection {
  return { id: `${from}->${to}`, nodeOriginId: from, nodeDestinationId: to };
}

function section(id: string, nodeIds: string[]): Section {
  return {
    id,
    name: id,
    xpThreshold: 0,
    order: 1,
    activities: nodeIds.map((nodeId): Activity => ({
      id: nodeId,
      name: nodeId,
      type: 'theory',
      isMandatory: true,
      allowedRetries: 0,
      positionX: 0,
      positionY: 0,
    })),
  };
}

describe('prerequisitesOf', () => {
  it('returns the origins of the edges that point to the node', () => {
    const connections = [edge('a', 'c'), edge('b', 'c'), edge('c', 'd')];
    expect(prerequisitesOf(connections, 'c')).toEqual(['a', 'b']);
    expect(prerequisitesOf(connections, 'a')).toEqual([]);
  });
});

describe('nodesThatWouldCloseCycle', () => {
  it('includes the node itself and every node it leads to, directly or not', () => {
    const connections = [edge('a', 'b'), edge('b', 'c'), edge('x', 'a')];
    expect([...nodesThatWouldCloseCycle(connections, 'a')].sort()).toEqual(['a', 'b', 'c']);
  });

  it('leaves out the nodes that come before (they are valid prerequisites)', () => {
    const connections = [edge('x', 'a'), edge('a', 'b')];
    expect(nodesThatWouldCloseCycle(connections, 'b').has('x')).toBe(false);
    expect(nodesThatWouldCloseCycle(connections, 'b').has('a')).toBe(false);
  });
});

describe('firstUnitWarnings (HU-13: first unit without prerequisites)', () => {
  const sections = [section('u1', ['n1', 'n2']), section('u2', ['n3'])];

  it('warns when the first node of the roadmap gets any prerequisite', () => {
    expect(firstUnitWarnings(sections, 'n1', ['n2'])).toEqual(['first-node']);
  });

  it('warns when a node of the first unit depends on another unit', () => {
    expect(firstUnitWarnings(sections, 'n2', ['n3'])).toEqual(['first-unit-depends-on-other-unit']);
  });

  it('allows prerequisites inside the first unit (read the material, then the challenge)', () => {
    expect(firstUnitWarnings(sections, 'n2', ['n1'])).toEqual([]);
  });

  it('says nothing for other units or without prerequisites', () => {
    expect(firstUnitWarnings(sections, 'n3', ['n1'])).toEqual([]);
    expect(firstUnitWarnings(sections, 'n1', [])).toEqual([]);
    expect(firstUnitWarnings([], 'n1', ['n2'])).toEqual([]);
  });
});

describe('blockReasonOf (HU-14)', () => {
  const act = (id: string, type: Activity['type'], extra: Partial<Activity> = {}): Activity => ({
    id,
    name: id,
    type,
    isMandatory: true,
    allowedRetries: 0,
    positionX: 0,
    positionY: 0,
    ...extra,
  });
  const content = act('c-1', 'theory');
  const quiz = act('q-1', 'theoretical-challenge');
  const unit: Section = {
    id: 's-1',
    name: 's-1',
    xpThreshold: 0,
    order: 1,
    activities: [content, quiz],
  };
  const roadmap = (extra: Partial<Roadmap> = {}): Roadmap => ({
    courseCohortId: 'c',
    name: 'c',
    sections: [unit],
    connections: [],
    ...extra,
  });
  const progress = (done: string[] = [], lives = 3): Progress => ({
    studentId: 's',
    courseCohortId: 'c',
    xpTotal: 0,
    currentLives: lives,
    nodes: done.map(nodeId => ({ nodeId, status: 'completed' as const })),
  });

  it('reports an archived course first', () => {
    expect(blockReasonOf(roadmap({ archived: true }), unit, quiz, progress([], 0))).toBe(
      'course_archived',
    );
  });

  it('reports a node the teacher switched off', () => {
    expect(
      blockReasonOf(roadmap(), unit, act('x', 'theory', { available: false }), progress()),
    ).toBe('node_unavailable');
  });

  it('reports no lives only for challenges', () => {
    const rm = roadmap({ connections: [edge('c-1', 'q-1')] });
    expect(blockReasonOf(rm, unit, quiz, progress(['c-1'], 0))).toBe('no_lives');
    expect(blockReasonOf(rm, unit, content, progress([], 0))).toBe('prerequisite_pending');
  });

  it('reports a pending prerequisite', () => {
    const rm = roadmap({ connections: [edge('c-1', 'q-1')] });
    expect(blockReasonOf(rm, unit, quiz, progress())).toBe('prerequisite_pending');
  });

  it('reports unread mandatory content for an evaluated node without pending prerequisites', () => {
    expect(blockReasonOf(roadmap(), unit, quiz, progress())).toBe('content_not_read');
  });

  it('falls back to a pending prerequisite when nothing else explains the lock', () => {
    expect(blockReasonOf(roadmap(), unit, quiz, progress(['c-1']))).toBe('prerequisite_pending');
  });
});
