import { describe, expect, it } from 'vitest';

import type { Activity, RuleGroup, Section } from '../data-access/roadmap/roadmap.models';
import { needsRuleTree } from './rule-tree';
import {
  addDraftLeaf,
  dissolveDraftGroup,
  draftFromRule,
  draftGroupIds,
  draftHasLeaf,
  draftLeafIds,
  draftToRule,
  emptyRequirementDraft,
  groupMarkedOperands,
  invalidMinXpGroupIds,
  isInternalUrl,
  isRequirementSelectable,
  lastGroupId,
  removeDraftLeaf,
  requirementBlockReason,
  requirementCanvasOf,
  requirementClosesCycle,
  requirementGroupViews,
  requirementItemsOf,
  requirementSummary,
  setDraftMinXp,
  setDraftOp,
  toggleDraftLeaf,
  type RequirementDraft,
  type RequirementGroupDraft,
  type RequirementRef,
  type RequirementUnit,
  type RequirementWords,
} from './requirement-picker';

function node(id: string, extra: Partial<Activity> = {}): Activity {
  return {
    id,
    name: `Nodo ${id}`,
    type: 'theory',
    isMandatory: true,
    positionX: 0,
    positionY: 0,
    ...extra,
  };
}

function boundary(id: string): Activity {
  return {
    id,
    name: id,
    isMandatory: false,
    positionX: 0,
    positionY: 0,
    boundary: 'start',
  };
}

function unit(id: string, activities: Activity[] = []): Section {
  return { id, name: `Unidad ${id}`, xpThreshold: 0, order: 0, activities };
}

const WORDS: RequirementWords = {
  and: 'y',
  or: 'o',
  xp: minXp => `${minXp} XP`,
};

const names = (id: string): string => id.toUpperCase();

function groupOf(draft: RequirementDraft, groupId: number): RequirementGroupDraft | undefined {
  return draft.operands.find(
    (operand): operand is RequirementGroupDraft =>
      operand.kind === 'group' && operand.id === groupId,
  );
}

describe('requirementCanvasOf', () => {
  const sections = [
    unit('u1', [boundary('s1'), node('a'), node('b'), boundary('end1')]),
    unit('u2', [node('c'), node('d')]),
    unit('u3', []),
  ];

  it('offers a node every unit and every node of the roadmap, before or after, never itself', () => {
    const canvas = requirementCanvasOf(sections, 'node', 'b');

    expect(canvas).not.toBeNull();
    expect(canvas?.ownerName).toBe('Nodo b');
    expect(canvas?.units.map(item => item.id)).toEqual(['u1', 'u2', 'u3']);
    expect(canvas?.units[0].items.map(item => item.id)).toEqual(['a', 'b']);
    expect(canvas?.units[0].items.map(item => item.eligible)).toEqual([true, true]);
    expect(canvas?.units[0].items[1].self).toBe(true);
    expect(canvas?.units[1].items.map(item => item.eligible)).toEqual([true, true]);
  });

  it('skips the boundary nodes the system wires to the unit', () => {
    const canvas = requirementCanvasOf(sections, 'node', 'a');

    expect(requirementItemsOf(canvas!).map(item => item.id)).toEqual(['a', 'b', 'c', 'd']);
    expect(requirementItemsOf(canvas!)[0].self).toBe(true);
  });

  it('offers a unit every other unit and every node of the roadmap', () => {
    const canvas = requirementCanvasOf(sections, 'section', 'u2');

    expect(canvas?.ownerName).toBe('Unidad u2');
    expect(canvas?.units.map(item => [item.id, item.eligible, item.self])).toEqual([
      ['u1', true, false],
      ['u2', false, true],
      ['u3', true, false],
    ]);
    expect(canvas?.units[0].nodeNames).toEqual(['Nodo a', 'Nodo b']);
    expect(canvas?.units[1].items.map(item => [item.id, item.eligible, item.ownUnit])).toEqual([
      ['c', false, true],
      ['d', false, true],
    ]);
  });

  it('marks the owner unit of a node so the canvas never offers it', () => {
    const canvas = requirementCanvasOf(sections, 'node', 'a');

    expect(canvas?.units.map(item => [item.id, item.eligible, item.self])).toEqual([
      ['u1', false, true],
      ['u2', true, false],
      ['u3', true, false],
    ]);
  });

  it('is null when the owner is not in the roadmap', () => {
    expect(requirementCanvasOf(sections, 'node', 'missing')).toBeNull();
    expect(requirementCanvasOf(sections, 'section', 'missing')).toBeNull();
  });

  it('records the path of every unit, so the screen can filter by section and subsection', () => {
    const tree: Section[] = [
      {
        ...unit('p', [node('p1')]),
        subsections: [
          {
            ...unit('z1', [node('a')]),
            parentSectionId: 'p',
            subsections: [{ ...unit('z2', [node('b')]), parentSectionId: 'z1' }],
          },
        ],
      },
      unit('other', [node('c')]),
    ];

    const canvas = requirementCanvasOf(tree, 'node', 'a');

    expect(canvas?.units.map(item => [item.id, item.pathIds])).toEqual([
      ['p', ['p']],
      ['z1', ['p', 'z1']],
      ['z2', ['p', 'z1', 'z2']],
      ['other', ['other']],
    ]);
  });

  it('refuses the units that hold the owner and the elements inside it', () => {
    const tree: Section[] = [
      {
        ...unit('p', [node('p1')]),
        subsections: [
          {
            ...unit('z1', [node('a')]),
            parentSectionId: 'p',
            subsections: [{ ...unit('z2', [node('b')]), parentSectionId: 'z1' }],
          },
        ],
      },
      unit('other', [node('c')]),
    ];

    const nodeCanvas = requirementCanvasOf(tree, 'node', 'b');
    const nodeUnit = (id: string): RequirementUnit | undefined =>
      nodeCanvas?.units.find(item => item.id === id);

    // Its own zone and the units that hold it are out; a node of the parent unit is still a way.
    expect([nodeUnit('z2')?.self, nodeUnit('z1')?.ancestor, nodeUnit('p')?.ancestor]).toEqual([
      true,
      true,
      true,
    ]);
    expect(nodeUnit('other')?.eligible).toBe(true);
    expect(nodeUnit('p')?.items[0].eligible).toBe(true);

    const zoneCanvas = requirementCanvasOf(tree, 'section', 'z1');
    const zoneUnit = (id: string): RequirementUnit | undefined =>
      zoneCanvas?.units.find(item => item.id === id);

    // A zone cannot require what it holds (its own zones and their nodes) nor what holds it.
    expect([zoneUnit('z2')?.descendant, zoneUnit('z2')?.items[0].eligible]).toEqual([true, false]);
    expect([zoneUnit('p')?.ancestor, zoneUnit('p')?.eligible]).toEqual([true, false]);
    expect(zoneUnit('z1')?.items[0].eligible).toBe(false);
    expect(zoneUnit('other')?.eligible).toBe(true);
  });

  it('keeps a sibling of the same unit selectable', () => {
    const canvas = requirementCanvasOf(sections, 'node', 'b');
    const sibling = canvas?.units[0].items.find(item => item.id === 'a');

    expect(sibling).toBeDefined();
    expect(isRequirementSelectable(sibling!)).toBe(true);
  });
});

describe('whether the rule may name a target', () => {
  it('accepts any element the canvas marks as a candidate', () => {
    expect(requirementBlockReason({ eligible: true, self: false })).toBeUndefined();
    expect(isRequirementSelectable({ eligible: true, self: false })).toBe(true);
  });

  it('refuses the owner itself, even when it was marked eligible by mistake', () => {
    expect(requirementBlockReason({ eligible: true, self: true })).toBe('self');
    expect(isRequirementSelectable({ eligible: true, self: true })).toBe(false);
  });

  it('refuses an optional node and says why', () => {
    expect(requirementBlockReason({ eligible: false, self: false, optional: true })).toBe(
      'optional',
    );
    expect(isRequirementSelectable({ eligible: false, self: false, optional: true })).toBe(false);
  });

  it('refuses a node inside the unit being configured', () => {
    expect(requirementBlockReason({ eligible: false, self: false, ownUnit: true })).toBe('ownUnit');
    expect(isRequirementSelectable({ eligible: false, self: false, ownUnit: true })).toBe(false);
  });

  it('refuses the container of the owner and what lives inside it, and says why', () => {
    expect(requirementBlockReason({ eligible: false, self: false, ancestor: true })).toBe(
      'ancestor',
    );
    expect(requirementBlockReason({ eligible: false, self: false, descendant: true })).toBe(
      'descendant',
    );
    expect(isRequirementSelectable({ eligible: false, self: false, ancestor: true })).toBe(false);
  });

  it('agrees with the canvas it was read from', () => {
    const canvas = requirementCanvasOf(
      [unit('u1', [node('a'), node('b')]), unit('u2', [node('c')])],
      'node',
      'b',
    );
    const items = requirementItemsOf(canvas!);

    expect(items.map(item => [item.id, requirementBlockReason(item)])).toEqual([
      ['a', undefined],
      ['b', 'self'],
      ['c', undefined],
    ]);
    expect(
      requirementCanvasOf(
        [unit('u1', [node('a')]), unit('u2', [node('c')])],
        'section',
        'u2',
      )?.units.map(item => [item.id, requirementBlockReason(item)]),
    ).toEqual([
      ['u1', undefined],
      ['u2', 'self'],
    ]);
  });
});

describe('the draft of the rule', () => {
  it('adds an element once and takes it out again', () => {
    const once = addDraftLeaf(addDraftLeaf(emptyRequirementDraft(), 'a'), 'a');

    expect(draftLeafIds(once)).toEqual(['a']);
    expect(draftLeafIds(toggleDraftLeaf(once, 'a'))).toEqual([]);
  });

  it('takes an element out of a group and drops the group it leaves empty', () => {
    const root = groupMarkedOperands(
      addDraftLeaf(addDraftLeaf(addDraftLeaf(emptyRequirementDraft(), 'a'), 'b'), 'c'),
      [
        { kind: 'leaf', itemId: 'a' },
        { kind: 'leaf', itemId: 'b' },
      ],
      'OR',
      1,
    );
    const withoutA = removeDraftLeaf(root, 'a');

    expect(draftLeafIds(withoutA)).toEqual(['c', 'b']);
    expect(draftGroupIds(withoutA)).toEqual([1]);
    expect(draftLeafIds(removeDraftLeaf(withoutA, 'b'))).toEqual(['c']);
    expect(draftGroupIds(removeDraftLeaf(withoutA, 'b'))).toEqual([]);
  });

  it('dissolves a group and keeps its members where it was', () => {
    const root = addDraftLeaf(
      groupMarkedOperands(
        addDraftLeaf(addDraftLeaf(emptyRequirementDraft(), 'a'), 'b'),
        [
          { kind: 'leaf', itemId: 'a' },
          { kind: 'leaf', itemId: 'b' },
        ],
        'AND',
        1,
      ),
      'c',
    );
    const flat = dissolveDraftGroup(root, 1);

    expect(draftGroupIds(flat)).toEqual([]);
    expect(draftLeafIds(flat)).toEqual(['a', 'b', 'c']);
  });

  it('nests a marked group inside a new one, keeping the leaves it already had', () => {
    const grouped = groupMarkedOperands(
      addDraftLeaf(addDraftLeaf(addDraftLeaf(emptyRequirementDraft(), 'a'), 'b'), 'c'),
      [
        { kind: 'leaf', itemId: 'a' },
        { kind: 'leaf', itemId: 'b' },
      ],
      'OR',
      1,
    );
    const refs: RequirementRef[] = [
      { kind: 'group', groupId: 1 },
      { kind: 'leaf', itemId: 'c' },
    ];
    const nested = groupMarkedOperands(grouped, refs, 'AND', 2);

    expect(draftGroupIds(nested)).toEqual([2, 1]);
    expect(draftLeafIds(nested)).toEqual(['c', 'a', 'b']);
    expect(lastGroupId(nested)).toBe(2);
    expect(groupOf(nested, 2)?.operands[1]).toMatchObject({ kind: 'group', id: 1 });
  });

  it('wraps a marked leaf of a group on its own, leaving the rest where it was', () => {
    const grouped = groupMarkedOperands(
      addDraftLeaf(addDraftLeaf(addDraftLeaf(emptyRequirementDraft(), 'a'), 'b'), 'c'),
      [
        { kind: 'leaf', itemId: 'a' },
        { kind: 'leaf', itemId: 'b' },
      ],
      'AND',
      1,
    );
    const again = groupMarkedOperands(grouped, [{ kind: 'leaf', itemId: 'a' }], 'OR', 2);

    expect(draftGroupIds(again)).toEqual([1, 2]);
    expect(requirementSummary(again, names, WORDS)).toBe('C y B y A');
  });

  it('does nothing when nothing is marked', () => {
    const root = addDraftLeaf(emptyRequirementDraft(), 'a');

    expect(groupMarkedOperands(root, [], 'AND', 1)).toBe(root);
  });

  it('sets the operator of the root and of a group', () => {
    const root = groupMarkedOperands(
      addDraftLeaf(addDraftLeaf(emptyRequirementDraft(), 'a'), 'b'),
      [
        { kind: 'leaf', itemId: 'a' },
        { kind: 'leaf', itemId: 'b' },
      ],
      'OR',
      1,
    );

    expect(setDraftOp(root, 0, 'OR').op).toBe('OR');
    expect(setDraftOp(root, 1, 'AND').operands[0]).toMatchObject({ kind: 'group', op: 'AND' });
  });

  it('reports only the minimum XP that is not a whole number of zero or more', () => {
    const root = setDraftMinXp(addDraftLeaf(emptyRequirementDraft(), 'a'), 0, '-1');
    const grouped = groupMarkedOperands(root, [{ kind: 'leaf', itemId: 'a' }], 'AND', 1);
    const withGroupXp = setDraftMinXp(grouped, 1, '12,5');

    expect(invalidMinXpGroupIds(withGroupXp)).toEqual([0, 1]);
    expect(invalidMinXpGroupIds(setDraftMinXp(withGroupXp, 0, ''))).toEqual([1]);
    expect(invalidMinXpGroupIds(setDraftMinXp(withGroupXp, 1, '200'))).toEqual([0]);
  });
});

describe('draftToRule', () => {
  const order = (id: string): number => ['a', 'b', 'c'].indexOf(id);

  it('keeps a single element as a flat AND rule', () => {
    const rule = draftToRule(addDraftLeaf(emptyRequirementDraft(), 'a'), order);

    expect(rule).toEqual({ op: 'AND', operands: [{ elementId: 'a' }] });
    expect(needsRuleTree(rule)).toBe(false);
  });

  it('sends the operator of a group and the minimum XP of each group', () => {
    const grouped = setDraftMinXp(
      groupMarkedOperands(
        addDraftLeaf(addDraftLeaf(addDraftLeaf(emptyRequirementDraft(), 'a'), 'b'), 'c'),
        [
          { kind: 'leaf', itemId: 'b' },
          { kind: 'leaf', itemId: 'c' },
        ],
        'OR',
        1,
      ),
      1,
      '200',
    );
    const rule = draftToRule(grouped, order);

    expect(rule).toEqual({
      op: 'AND',
      operands: [
        { elementId: 'a' },
        { op: 'OR', operands: [{ elementId: 'b' }, { elementId: 'c' }], minXp: 200 },
      ],
    });
    expect(needsRuleTree(rule)).toBe(true);
  });

  it('orders the leaves of every group by course order', () => {
    const grouped = groupMarkedOperands(
      addDraftLeaf(addDraftLeaf(addDraftLeaf(emptyRequirementDraft(), 'c'), 'a'), 'b'),
      [
        { kind: 'leaf', itemId: 'c' },
        { kind: 'leaf', itemId: 'b' },
        { kind: 'leaf', itemId: 'a' },
      ],
      'AND',
      1,
    );
    const rule = draftToRule(grouped, order);

    expect(rule.operands[0]).toEqual({
      op: 'AND',
      operands: [{ elementId: 'a' }, { elementId: 'b' }, { elementId: 'c' }],
    });
  });

  it('ignores an invalid minimum XP instead of sending it (the page blocks the save first)', () => {
    const root = setDraftMinXp(addDraftLeaf(emptyRequirementDraft(), 'a'), 0, 'mucho');

    expect(draftToRule(root, order)).toEqual({ op: 'AND', operands: [{ elementId: 'a' }] });
  });
});

describe('draftFromRule', () => {
  it('reads a nested rule into groups and keeps a flat one flat', () => {
    const rule: RuleGroup = {
      op: 'AND',
      operands: [
        { elementId: 'a' },
        { op: 'OR', operands: [{ elementId: 'b' }, { elementId: 'c' }] },
      ],
    };
    const { draft, dropped } = draftFromRule(rule, new Set(['a', 'b', 'c']));

    expect(dropped).toEqual([]);
    expect(draft.op).toBe('AND');
    expect(draftGroupIds(draft)).toEqual([1]);
    expect(draftLeafIds(draft)).toEqual(['a', 'b', 'c']);
    expect(draftToRule(draft)).toEqual(rule);
  });

  it('drops the leaves the canvas does not know and reports them', () => {
    const rule: RuleGroup = { op: 'OR', operands: [{ elementId: 'a' }, { elementId: 'ghost' }] };
    const { draft, dropped } = draftFromRule(rule, new Set(['a']));

    expect(dropped).toEqual(['ghost']);
    expect(draftLeafIds(draft)).toEqual(['a']);
  });
});

describe('requirementSummary', () => {
  it('reads a group inside the rule as A y (B o C) · 200 XP', () => {
    const root = setDraftMinXp(
      groupMarkedOperands(
        addDraftLeaf(addDraftLeaf(addDraftLeaf(emptyRequirementDraft(), 'a'), 'b'), 'c'),
        [
          { kind: 'leaf', itemId: 'b' },
          { kind: 'leaf', itemId: 'c' },
        ],
        'OR',
        1,
      ),
      0,
      '200',
    );

    expect(requirementSummary(root, names, WORDS)).toBe('A y (B o C) · 200 XP');
  });

  it('is empty when nothing is required', () => {
    expect(requirementSummary(emptyRequirementDraft(), names, WORDS)).toBe('');
  });

  it('shows a unit minimum XP even when no other unit is required', () => {
    const draft = setDraftMinXp(emptyRequirementDraft(), 0, '200');
    expect(requirementSummary(draft, names, WORDS)).toBe('200 XP');
  });
});

describe('requirementGroupViews', () => {
  it('lists the root and the nested groups with their depth', () => {
    const grouped = groupMarkedOperands(
      addDraftLeaf(addDraftLeaf(addDraftLeaf(emptyRequirementDraft(), 'a'), 'b'), 'c'),
      [
        { kind: 'leaf', itemId: 'a' },
        { kind: 'leaf', itemId: 'b' },
      ],
      'AND',
      1,
    );
    const nested = groupMarkedOperands(grouped, [{ kind: 'group', groupId: 1 }], 'OR', 2);
    const views = requirementGroupViews(nested, names, id => `Grupo ${id}`);

    expect(views.map(view => [view.id, view.depth])).toEqual([
      [0, 0],
      [2, 1],
      [1, 2],
    ]);
    expect(views[0].groups).toEqual([{ id: 2, label: 'Grupo 2' }]);
    expect(views[2].leaves.map(leaf => leaf.name)).toEqual(['A', 'B']);
  });
});

describe('draftHasLeaf', () => {
  it('finds a leaf inside a group', () => {
    const grouped = groupMarkedOperands(
      addDraftLeaf(addDraftLeaf(emptyRequirementDraft(), 'a'), 'b'),
      [{ kind: 'leaf', itemId: 'b' }],
      'AND',
      1,
    );

    expect(draftHasLeaf(grouped, 'b')).toBe(true);
    expect(draftHasLeaf(grouped, 'c')).toBe(false);
  });
});

describe('isInternalUrl', () => {
  it('accepts app paths and rejects another site', () => {
    expect(isInternalUrl('/roadmap/teacher/course/1/map')).toBe(true);
    expect(isInternalUrl('//evil.test/path')).toBe(false);
    expect(isInternalUrl('https://evil.test')).toBe(false);
    expect(isInternalUrl(null)).toBe(false);
  });
});

describe('subsection requirement candidates', () => {
  it('finds a node in a subsection and offers every other node of the roadmap', () => {
    const parent = unit('parent');
    parent.subsections = [unit('sub', [node('a'), node('b'), node('c')])];
    const canvas = requirementCanvasOf([parent], 'node', 'b');
    expect(canvas?.ownerUnitId).toBe('sub');
    expect(
      canvas &&
        requirementItemsOf(canvas)
          .filter(item => item.eligible && !item.self)
          .map(item => item.id),
    ).toEqual(['a', 'c']);
  });
});

describe('requirementClosesCycle', () => {
  it('refuses a node that already depends on the owner', () => {
    const sections = [
      unit('u1', [
        node('a', {
          rule: { op: 'AND', operands: [{ elementId: 'c', elementType: 'NODE' }] },
        }),
      ]),
      unit('u2', [node('c')]),
    ];

    expect(requirementClosesCycle(sections, [], 'node', 'c', 'a')).toBe(true);
    expect(requirementClosesCycle(sections, [], 'node', 'c', 'b')).toBe(false);
  });

  it('refuses a whole unit that already requires the owner node', () => {
    const second = unit('u2', [node('c')]);
    second.rule = { op: 'AND', operands: [{ elementId: 'c', elementType: 'NODE' }] };
    const sections = [unit('u1', [node('a')]), second];

    expect(requirementClosesCycle(sections, [], 'node', 'c', 'u2')).toBe(true);
  });

  it('follows flat connections when no rule tree is stored', () => {
    const sections = [unit('u1', [node('a'), node('b')])];

    expect(
      requirementClosesCycle(
        sections,
        [{ id: 'ab', nodeOriginId: 'a', nodeDestinationId: 'b' }],
        'node',
        'a',
        'b',
      ),
    ).toBe(true);
    expect(requirementClosesCycle(sections, [], 'node', 'a', 'b')).toBe(false);
  });
});
