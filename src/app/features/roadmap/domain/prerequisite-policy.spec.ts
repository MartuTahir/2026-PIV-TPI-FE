import { describe, expect, it } from 'vitest';

import type { Activity, Connection, Section } from '../data-access/roadmap/roadmap.models';
import { prerequisitePolicy, type PrerequisiteRef } from './prerequisite-policy';

const nodeRef = (id: string): PrerequisiteRef => ({ kind: 'node', id });
const sectionRef = (id: string): PrerequisiteRef => ({ kind: 'section', id });
const activity = (id: string, extra: Partial<Activity> = {}): Activity => ({
  id,
  name: id,
  type: 'theory',
  isMandatory: true,
  allowedRetries: 0,
  positionX: 0,
  positionY: 0,
  ...extra,
});
const unit = (id: string, activities: Activity[], extra: Partial<Section> = {}): Section => ({
  id,
  name: id,
  order: 1,
  xpThreshold: 0,
  activities,
  ...extra,
});
const edge = (from: string, to: string): Connection => ({
  id: `${from}-${to}`,
  nodeOriginId: from,
  nodeDestinationId: to,
});

describe('prerequisitePolicy', () => {
  it('allows later nodes and nodes in other units without treating order as eligibility', () => {
    const sections = [unit('u1', [activity('a')]), unit('u2', [activity('b'), activity('c')])];
    const validate = prerequisitePolicy(sections, []);
    expect(validate(nodeRef('a'), nodeRef('c')).allowed).toBe(true);
    expect(validate(sectionRef('u1'), sectionRef('u2')).allowed).toBe(true);
    expect(prerequisitePolicy([...sections].reverse(), [])(nodeRef('a'), nodeRef('c'))).toEqual(
      validate(nodeRef('a'), nodeRef('c')),
    );
  });

  it('rejects optional content but permits eligible content under DEC-023', () => {
    const validate = prerequisitePolicy(
      [
        unit('u', [
          activity('owner'),
          activity('content'),
          activity('optional', { isMandatory: false }),
        ]),
      ],
      [],
    );
    expect(validate(nodeRef('owner'), nodeRef('content')).allowed).toBe(true);
    expect(validate(nodeRef('owner'), nodeRef('optional')).reasons).toEqual(['optional']);
  });

  it('reports missing references and self-links without relying on a UI filter', () => {
    const validate = prerequisitePolicy([unit('u', [activity('a')])], []);
    expect(validate(nodeRef('a'), nodeRef('gone')).reasons).toEqual(['missing']);
    expect(validate(nodeRef('gone'), nodeRef('a')).reasons).toEqual(['missing']);
    expect(validate(nodeRef('a'), nodeRef('a')).reasons).toEqual(['self']);
  });

  it('does not conflate a node id with the same id in another section identity', () => {
    const validate = prerequisitePolicy([unit('same', []), unit('other', [activity('same')])], []);
    expect(validate(nodeRef('same'), sectionRef('same')).allowed).toBe(true);
  });

  it('rejects indirect node cycles even across units', () => {
    const validate = prerequisitePolicy(
      [unit('u1', [activity('a')]), unit('u2', [activity('b'), activity('c')])],
      [edge('a', 'b'), edge('b', 'c')],
    );
    expect(validate(nodeRef('a'), nodeRef('c')).reasons).toEqual(['cycle']);
    expect(validate(nodeRef('c'), nodeRef('a')).allowed).toBe(true);
  });

  it('reads nested rule leaves even when graph projection is absent', () => {
    const validate = prerequisitePolicy(
      [
        unit('u', [
          activity('a'),
          activity('b', {
            rule: {
              op: 'AND',
              operands: [{ op: 'OR', operands: [{ elementId: 'a' }], minXp: 200 }],
            },
          }),
        ]),
      ],
      [],
    );
    expect(validate(nodeRef('a'), nodeRef('b')).reasons).toEqual(['cycle']);
  });

  it('uses the saved AST instead of stale projected edges', () => {
    const validate = prerequisitePolicy(
      [
        unit('u', [
          activity('a'),
          activity('b', {
            rule: { op: 'AND', operands: [] },
          }),
        ]),
      ],
      [edge('a', 'b')],
    );
    expect(validate(nodeRef('a'), nodeRef('b')).allowed).toBe(true);
  });

  it('detects section cycles instead of preventing every forward section reference', () => {
    const validate = prerequisitePolicy(
      [unit('u1', []), unit('u2', [], { prerequisiteSectionIds: ['u1'] })],
      [],
    );
    expect(validate(sectionRef('u1'), sectionRef('u2')).reasons).toEqual(['cycle']);
    expect(validate(sectionRef('u2'), sectionRef('u1')).allowed).toBe(true);
  });

  it('rejects ancestors and descendants at any nesting depth', () => {
    const inner = unit('inner', [activity('n')]);
    const child = unit('child', [], { subsections: [inner] });
    const validate = prerequisitePolicy([unit('root', [], { subsections: [child] })], []);
    expect(validate(nodeRef('n'), sectionRef('root')).reasons).toContain('containment');
    expect(validate(sectionRef('root'), sectionRef('inner')).reasons).toContain('containment');
    expect(validate(sectionRef('inner'), sectionRef('root')).reasons).toContain('containment');
  });

  it('detects mixed cycles through mandatory section completion dependencies', () => {
    const validate = prerequisitePolicy(
      [unit('u1', [activity('a')]), unit('u2', [activity('b')])],
      [edge('a', 'b')],
    );
    expect(validate(nodeRef('a'), sectionRef('u2')).reasons).toContain('cycle');
  });

  it('does not make an optional descendant a section completion dependency', () => {
    const validate = prerequisitePolicy(
      [unit('u1', [activity('a')]), unit('u2', [activity('b', { isMandatory: false })])],
      [edge('a', 'b')],
    );
    expect(validate(nodeRef('a'), sectionRef('u2')).allowed).toBe(true);
  });

  it('terminates for malformed cyclic parent metadata', () => {
    const validate = prerequisitePolicy(
      [
        unit('a', [], { parentSectionId: 'b' }),
        unit('b', [activity('n')], { parentSectionId: 'a' }),
      ],
      [],
    );
    expect(validate(nodeRef('n'), sectionRef('a')).reasons).toContain('containment');
  });
});
