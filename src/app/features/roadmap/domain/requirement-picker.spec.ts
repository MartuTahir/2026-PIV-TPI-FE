import { describe, expect, it } from 'vitest';

import type { Activity, RuleGroup, Section } from '../data-access/roadmap/roadmap.models';
import type { PrerequisiteRejection, PrerequisiteVerdict } from './prerequisite-policy';
import { needsRuleTree } from './rule-tree';
import {
  addDraftLeaf,
  addEmptyDraftGroup,
  applyCandidateBatch,
  canvasVerdictOf,
  dissolveDraftGroup,
  draftFromRule,
  draftGroupIds,
  draftHasLeaf,
  draftLeafIds,
  draftToRule,
  emptyRequirementDraft,
  groupMarkedOperands,
  invalidDraftLeafIds,
  invalidMinXpGroupIds,
  isInternalUrl,
  lastGroupId,
  removeDraftLeaf,
  requirementCanvasOf,
  requirementGroupViews,
  requirementItemsOf,
  requirementSummary,
  setDraftMinXp,
  setDraftOp,
  toggleBatchCandidate,
  toggleDraftLeaf,
  type RequirementDraft,
  type RequirementGroupDraft,
  type RequirementLeafDraft,
  type RequirementRef,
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

  it('offers a node every other node of the course, whatever its position or unit', () => {
    const canvas = requirementCanvasOf(sections, 'node', 'b');

    expect(canvas).not.toBeNull();
    expect(canvas?.ownerName).toBe('Nodo b');
    expect(canvas?.ownerUnitId).toBe('u1');
    expect(canvas?.units.map(item => item.id)).toEqual(['u1', 'u2', 'u3']);
    expect(requirementItemsOf(canvas!).map(item => [item.id, item.eligible])).toEqual([
      ['a', true],
      ['b', false],
      ['c', true],
      ['d', true],
    ]);
    expect(requirementItemsOf(canvas!).map(item => item.index)).toEqual([0, 1, 2, 3]);
    expect(canvas?.units[0].items[1].self).toBe(true);
    expect(canvas?.units[0].items[1].reasons).toEqual(['self']);
  });

  it('lets a node require one placed after it (order is not a rule)', () => {
    const canvas = requirementCanvasOf(sections, 'node', 'a');

    expect(requirementItemsOf(canvas!).find(item => item.id === 'b')?.eligible).toBe(true);
  });

  it('refuses an optional node and a cycle, saying why', () => {
    const withOptional = [
      unit('u1', [node('a'), node('b', { isMandatory: false })]),
      unit('u2', [node('c', { rule: { op: 'AND', operands: [{ elementId: 'a' }] } })]),
    ];
    const canvas = requirementCanvasOf(withOptional, 'node', 'a');
    const items = requirementItemsOf(canvas!);

    expect(items.find(item => item.id === 'b')?.reasons).toEqual(['optional']);
    expect(items.find(item => item.id === 'c')?.reasons).toEqual(['cycle']);
    expect(canvasVerdictOf(canvas!, 'node')('ghost')).toEqual({
      allowed: false,
      reasons: ['missing'],
    });
  });

  it('skips the boundary nodes the system wires to the unit', () => {
    const canvas = requirementCanvasOf(sections, 'node', 'a');

    expect(canvas?.units[0].items.map(item => item.id)).toEqual(['a', 'b']);
    expect(requirementItemsOf(canvas!)[0].self).toBe(true);
  });

  it('offers a unit every other unit of the course, before or after it', () => {
    const canvas = requirementCanvasOf(sections, 'section', 'u2');

    expect(canvas?.ownerName).toBe('Unidad u2');
    expect(canvas?.units.map(item => [item.id, item.eligible])).toEqual([
      ['u1', true],
      ['u2', false],
      ['u3', true],
    ]);
    expect(canvas?.units[1].reasons).toEqual(['self']);
    expect(canvas?.units[0].nodeNames).toEqual(['Nodo a', 'Nodo b']);
  });

  it('is null when the owner is not in the roadmap', () => {
    expect(requirementCanvasOf(sections, 'node', 'missing')).toBeNull();
    expect(requirementCanvasOf(sections, 'section', 'missing')).toBeNull();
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
    const { draft, invalid } = draftFromRule(rule, new Set(['a', 'b', 'c']));

    expect(invalid).toEqual([]);
    expect(draft.op).toBe('AND');
    expect(draftGroupIds(draft)).toEqual([1]);
    expect(draftLeafIds(draft)).toEqual(['a', 'b', 'c']);
    expect(draftToRule(draft)).toEqual(rule);
  });

  it('keeps the leaves the policy refuses where they were and reports them', () => {
    const rule: RuleGroup = {
      op: 'AND',
      operands: [
        { elementId: 'a' },
        { op: 'OR', operands: [{ elementId: 'ghost' }, { elementId: 'b' }] },
      ],
    };
    const { draft, invalid } = draftFromRule(rule, new Set(['a', 'b']));

    expect(invalid).toEqual(['ghost']);
    expect(draftLeafIds(draft)).toEqual(['a', 'ghost', 'b']);
    expect(draftToRule(draft)).toEqual(rule);
    const verdict = (id: string): PrerequisiteVerdict =>
      id === 'ghost' ? { allowed: false, reasons: ['missing'] } : { allowed: true, reasons: [] };
    expect(invalidDraftLeafIds(draft, verdict)).toEqual(['ghost']);
    expect(invalidDraftLeafIds(removeDraftLeaf(draft, 'ghost'), verdict)).toEqual([]);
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
  it('finds a node in a subsection and offers its siblings in any position', () => {
    const parent = unit('parent');
    parent.subsections = [unit('sub', [node('a'), node('b'), node('c')])];
    const canvas = requirementCanvasOf([parent], 'node', 'b');
    expect(canvas?.ownerUnitId).toBe('sub');
    expect(
      canvas &&
        requirementItemsOf(canvas)
          .filter(item => item.eligible)
          .map(item => item.id),
    ).toEqual(['a', 'c']);
  });
});

describe('applyCandidateBatch', () => {
  const leaf = (id: string): RequirementLeafDraft => ({ kind: 'leaf', itemId: id });
  const allow =
    (refused: Record<string, PrerequisiteRejection> = {}) =>
    (id: string): PrerequisiteVerdict =>
      refused[id] ? { allowed: false, reasons: [refused[id]] } : { allowed: true, reasons: [] };
  const base: RequirementDraft = {
    op: 'AND',
    minXpText: '200',
    operands: [leaf('a'), { kind: 'group', id: 1, op: 'OR', minXpText: '', operands: [leaf('b')] }],
  };

  it('adds the whole batch to the active group and nothing else', () => {
    const result = applyCandidateBatch(base, ['c', 'd'], 1, 'active', allow());

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.added).toEqual(['c', 'd']);
    expect(result.draft.minXpText).toBe('200');
    expect(groupOf(result.draft, 1)?.operands).toEqual([leaf('b'), leaf('c'), leaf('d')]);
    expect(result.draft.operands[0]).toEqual(leaf('a'));
  });

  it('wraps the batch in a new AND or OR group inside the active one', () => {
    const result = applyCandidateBatch(base, ['c', 'd'], 0, 'or', allow());

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.groupId).toBe(2);
    expect(groupOf(result.draft, 2)).toEqual({
      kind: 'group',
      id: 2,
      op: 'OR',
      minXpText: '',
      operands: [leaf('c'), leaf('d')],
    });
    expect(groupOf(result.draft, 1)).toEqual(groupOf(base, 1));
  });

  it('rejects the whole batch when one element is refused, with every reason', () => {
    const result = applyCandidateBatch(base, ['c', 'x'], 0, 'active', allow({ x: 'cycle' }));

    expect(result).toEqual({
      ok: false,
      cause: 'rejected',
      rejected: [{ id: 'x', reasons: ['cycle'] }],
    });
  });

  it('skips elements already in the draft and refuses a group that is gone', () => {
    const again = applyCandidateBatch(base, ['a', 'b'], 0, 'and', allow());
    expect(again.ok && again.draft).toBe(base);

    expect(applyCandidateBatch(base, ['c'], 9, 'active', allow())).toEqual({
      ok: false,
      cause: 'group-missing',
      rejected: [],
    });
    expect(applyCandidateBatch(base, [], 0, 'active', allow())).toEqual({
      ok: false,
      cause: 'empty',
      rejected: [],
    });
  });

  it('toggles a candidate in the batch keeping the marking order', () => {
    expect(toggleBatchCandidate(['a'], 'b')).toEqual(['a', 'b']);
    expect(toggleBatchCandidate(['a', 'b'], 'a')).toEqual(['b']);
  });
});

describe('addEmptyDraftGroup', () => {
  it('creates an empty group inside the active one that survives removing another leaf', () => {
    const draft = addDraftLeaf(addDraftLeaf(emptyRequirementDraft(), 'a'), 'b');
    const created = addEmptyDraftGroup(draft, 0, 'OR');

    expect(created?.groupId).toBe(1);
    const after = removeDraftLeaf(created!.draft, 'b');
    expect(draftGroupIds(after)).toEqual([1]);
    expect(draftToRule(after)).toEqual({ op: 'AND', operands: [{ elementId: 'a' }] });
    expect(addEmptyDraftGroup(draft, 7)).toBeNull();
  });

  it('keeps an explicit zero minimum in the rule but leaves it out of the summary', () => {
    const draft = setDraftMinXp(addDraftLeaf(emptyRequirementDraft(), 'a'), 0, '0');

    expect(draftToRule(draft).minXp).toBe(0);
    expect(requirementSummary(draft, names, WORDS)).toBe('A');
  });
});
