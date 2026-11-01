import { describe, expect, it } from 'vitest';

import type { Activity, Section } from '../../data-access/roadmap/roadmap.models';
import { NODE_TYPES } from '../../data-access/roadmap/roadmap.models';
import {
  CREATABLE_NODE_TYPES,
  insertionNodesOf,
  isCreatableNodeType,
  nodeResultFromEditor,
} from './node-creation-wizard.selection';

/** A start/end boundary as the backend sends it (HU-64). */
function boundary(id: string, kind: 'start' | 'end'): Activity {
  return {
    id,
    name: `Frontera ${id}`,
    boundary: kind,
    isMandatory: true,
    allowedRetries: 0,
    positionX: 0,
    positionY: 0,
  };
}

function editable(id: string): Activity {
  return {
    id,
    name: `Nodo ${id}`,
    type: 'theory',
    isMandatory: true,
    allowedRetries: 1,
    positionX: 0,
    positionY: 0,
  };
}

function section(activities: Activity[]): Section {
  return { id: 'u1', name: 'Funciones', xpThreshold: 0, order: 1, activities };
}

describe('node creation wizard: unit boundaries (HU-64)', () => {
  it('never offers a start or an end as the type of the node it creates', () => {
    expect(isCreatableNodeType('START')).toBe(false);
    expect(isCreatableNodeType('END')).toBe(false);
    expect(isCreatableNodeType('start')).toBe(false);
    expect(isCreatableNodeType('')).toBe(false);
    expect(isCreatableNodeType(undefined)).toBe(false);
  });

  it('offers exactly the editable catalog, so a boundary has no type to create', () => {
    expect([...CREATABLE_NODE_TYPES]).toEqual([
      'theory',
      'theoretical-challenge',
      'practical-challenge',
      'boss',
    ]);
    for (const type of CREATABLE_NODE_TYPES) {
      expect(isCreatableNodeType(type)).toBe(true);
      // Everything the assistant creates belongs to the editable catalog, never to the boundaries.
      expect(NODE_TYPES).toContain(type);
    }
    expect(CREATABLE_NODE_TYPES).not.toContain('START');
    expect(CREATABLE_NODE_TYPES).not.toContain('END');
  });

  it('does not offer a boundary as a place to insert the new node', () => {
    const unit = section([boundary('start-1', 'start'), editable('n-1'), boundary('end-1', 'end')]);

    expect(insertionNodesOf(unit).map(node => node.id)).toEqual(['n-1']);
    expect(insertionNodesOf(undefined)).toEqual([]);
  });
});

describe('shared editor creation adapter', () => {
  it('preserves the destination and explicit rule while mapping the node', () => {
    const rule = {
      op: 'OR' as const,
      operands: [{ elementId: 'required', elementType: 'NODE' as const }],
    };
    const result = nodeResultFromEditor(
      {
        title: '  Practice  ',
        description: 'Description',
        nodeType: 'practical-challenge',
        challengeId: 'challenge',
        rule,
      },
      'section',
      'previous',
      { op: 'AND', operands: [] },
    );
    expect(result.sectionId).toBe('section');
    expect(result.position).toBe('previous');
    expect(result.node.name).toBe('Practice');
    expect(result.node.challengeId).toBe('challenge');
    expect(result.rule).toEqual(rule);
  });

  it('keeps the preloaded rule when the shared editor does not change it', () => {
    const rule = {
      op: 'AND' as const,
      operands: [{ elementId: 'source', elementType: 'SECTION' as const }],
    };
    const result = nodeResultFromEditor(
      { title: 'Reading', description: '', nodeType: 'theory' },
      'section',
      '__end',
      rule,
    );
    expect(result.rule).toEqual(rule);
  });
});
