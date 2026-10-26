import { describe, expect, it } from 'vitest';

import { snakeToCamel, transformKeys } from '../../../core/utils/case-converter.util';
import type {
  BackendRuleNode,
  BackendRuleTreeRequest,
  BackendRulesRequest,
  BackendSectionRulesRequest,
} from '../data-access/roadmap-http/backend-roadmap.dto';
import {
  fromBackendRule,
  toBackendRuleTreeBody,
  toBackendRulesBody,
  toBackendSectionRulesBody,
} from '../data-access/roadmap-http/roadmap-mapper';
import { type Wire, wireBodyOf } from '../data-access/roadmap-http/roadmap-wire.testing';
import type { PrerequisiteMode, RuleGroup } from '../data-access/roadmap/roadmap.models';
import {
  addDraftLeaf,
  addEmptyDraftGroup,
  draftFromRule,
  draftToRule,
  emptyRequirementDraft,
  groupMarkedOperands,
  setDraftMinXp,
  setDraftOp,
  type RequirementDraft,
} from './requirement-picker';
import { needsRuleTree, ruleLeaves, validateRule } from './rule-tree';

/** Course position of each element, as the canvas numbers them (`requirementItemsOf(...).index`). */
const POSITION: ReadonlyMap<string, number> = new Map([
  ['a', 1],
  ['b', 2],
  ['c', 3],
  ['d', 4],
]);

function positionOf(id: string): number {
  return POSITION.get(id) ?? 0;
}

/** A draft with the elements marked in this order, all in the root group. */
function draftOf(...ids: string[]): RequirementDraft {
  let draft = emptyRequirementDraft();
  for (const id of ids) draft = addDraftLeaf(draft, id);
  return draft;
}

/** A draft whose marked `grouped` elements were wrapped in group 1 with `op`. */
function groupedDraft(ids: string[], grouped: string[], op: PrerequisiteMode): RequirementDraft {
  const refs = grouped.map(itemId => ({ kind: 'leaf' as const, itemId }));
  return groupMarkedOperands(draftOf(...ids), refs, op, 1);
}

/** What `RoadmapStore.saveRules` / `saveUnitRules` receive from a screen. */
interface RuleChoice {
  mode: PrerequisiteMode;
  prerequisiteIds: string[];
  rule?: RuleGroup;
}

/**
 * The choice exactly as `save()` builds it in `graph-editor-page.component.ts` and in
 * `requirements-picker-page.component.ts`: the flat fields always, the tree only when
 * `needsRuleTree` says a flat rule would lose something.
 */
function screenChoiceOf(draft: RequirementDraft): RuleChoice {
  const rule = draftToRule(draft, positionOf);
  return {
    mode: rule.op,
    prerequisiteIds: ruleLeaves(rule),
    ...(needsRuleTree(rule) ? { rule } : {}),
  };
}

/**
 * Wire body of `PATCH /nodes/{nodeId}/rules` for a choice: `saveRules` routes a choice with `rule`
 * to `updateRuleTree` and any other to `updateRules` (routing pinned over HTTP in
 * `roadmap.store.contract.spec.ts`); the adapter builds the body with these two mappers.
 */
function nodeWireOf(choice: RuleChoice): unknown {
  return wireBodyOf(
    choice.rule
      ? toBackendRuleTreeBody(choice.rule)
      : toBackendRulesBody(choice.mode, choice.prerequisiteIds),
  );
}

/** Wire body of `PATCH /sections/{sectionId}/rules`, routed the same way by `saveUnitRules`. */
function unitWireOf(choice: RuleChoice): unknown {
  return wireBodyOf(
    choice.rule
      ? toBackendRuleTreeBody(choice.rule)
      : toBackendSectionRulesBody(choice.mode, choice.prerequisiteIds),
  );
}

/** A wire answer as the response interceptor hands it to the mapper (camelCase keys). */
function readBack(wire: unknown): RuleGroup | undefined {
  return fromBackendRule(transformKeys(wire, snakeToCamel) as BackendRuleNode);
}

/**
 * Rule shapes the teacher's rule editors produce and the JSON they put on the wire.
 *
 * Pins the chain draft -> `draftToRule` -> screen choice -> mapper -> `caseConverterInterceptor`
 * for `PATCH /nodes/{nodeId}/rules` (HU-13 flat, HU-59 tree) and `PATCH /sections/{sectionId}/rules`
 * (HU-58), as audited in docs/roadmap/graph-editor-contract-audit.md (rows 1, 2, 5, 6, 7). Callers:
 * «Guardar» of the graph editor (prerequisites panel) and of the prerequisites screen, for a node or
 * a unit. Breaking it changes what the backend stores as the unlock gate of a student, or makes it
 * reject (400) a rule the teacher saw as valid.
 */
describe('rule wire contract (draft to PATCH body)', () => {
  /**
   * Flat node rules keep the body the backend has always taken: `BackendRulesRequest`, i.e.
   * `{ mode, prerequisite_node_ids }` on the wire (audit row 1). The tree body is reserved for what
   * a flat list cannot say, so a plain AND/OR never depends on the HU-59 tree parser.
   */
  describe('flat node rules (BackendRulesRequest)', () => {
    /*
     * Contract: a root with only leaves goes flat, leaves in course order (audit row 3, DTO
     * `BackendRulesRequest`).
     * Given the teacher marks c, a and b (in that click order) under the AND root
     * When the screen saves
     * Then the wire body is `{ mode: 'AND', prerequisite_node_ids: [a, b, c] }`, with no `rule`.
     */
    it('sends AND of every marked element as mode + prerequisite_node_ids, in course order', () => {
      const choice = screenChoiceOf(draftOf('c', 'a', 'b'));

      const expected: Wire<BackendRulesRequest> = {
        mode: 'AND',
        prerequisite_node_ids: ['a', 'b', 'c'],
      };
      expect(choice.rule).toBeUndefined();
      expect(nodeWireOf(choice)).toEqual(expected);
    });

    /*
     * Contract: the root operator travels as `mode` of the flat body (DTO `BackendRulesRequest`).
     * Given the root group is switched to OR with two elements marked
     * When the screen saves
     * Then the body is `{ mode: 'OR', prerequisite_node_ids: [a, b] }`.
     */
    it('sends OR as the mode of the flat body', () => {
      const choice = screenChoiceOf(setDraftOp(draftOf('b', 'a'), 0, 'OR'));

      const expected: Wire<BackendRulesRequest> = {
        mode: 'OR',
        prerequisite_node_ids: ['a', 'b'],
      };
      expect(nodeWireOf(choice)).toEqual(expected);
    });

    /*
     * Contract: a group with a single operand is sent as AND, there is nothing to combine
     * (`draftToRule` doc comment).
     * Given the root is OR but only one element is marked
     * When the screen saves
     * Then the mode on the wire is AND.
     */
    it('collapses a single requirement to AND: there is nothing to combine', () => {
      const choice = screenChoiceOf(setDraftOp(draftOf('a'), 0, 'OR'));

      const expected: Wire<BackendRulesRequest> = { mode: 'AND', prerequisite_node_ids: ['a'] };
      expect(nodeWireOf(choice)).toEqual(expected);
    });

    /*
     * Contract: "An empty list with no tree clears the rules" (`RuleSaveRequest` in
     * roadmap.models.ts, port `updateRules`).
     * Given nothing is marked
     * When the screen saves
     * Then the flat body goes with an empty id list, never an empty `{ rule }`.
     */
    it('clears the rules with an empty flat body when nothing is marked', () => {
      const choice = screenChoiceOf(emptyRequirementDraft());

      const expected: Wire<BackendRulesRequest> = { mode: 'AND', prerequisite_node_ids: [] };
      expect(nodeWireOf(choice)).toEqual(expected);
    });

    /*
     * Contract: groups the teacher left empty never reach the backend, which answers 400
     * `rule.empty-group` for them (port `updateRuleTree`, audit row 5).
     * Given a and b are marked and an empty OR group was added next to them
     * When the screen saves
     * Then the empty group is dropped and the rule goes flat.
     */
    it('keeps the flat body when the only group is an empty one', () => {
      const withGroup = addEmptyDraftGroup(draftOf('a', 'b'), 0, 'OR');

      const choice = screenChoiceOf(withGroup?.draft ?? emptyRequirementDraft());

      const expected: Wire<BackendRulesRequest> = {
        mode: 'AND',
        prerequisite_node_ids: ['a', 'b'],
      };
      expect(withGroup?.groupId).toBe(1);
      expect(nodeWireOf(choice)).toEqual(expected);
    });
  });

  /**
   * Combined node rules (HU-59) go as `BackendRuleTreeRequest`: `{ rule }` alone, groups with
   * `op` / `operands`, leaves as `{ element_id }` and an optional `min_xp` (audit rows 1, 6, 7).
   * The flat fields are not sent next to it: the backend reads one form or the other.
   */
  describe('combined node rules (BackendRuleTreeRequest)', () => {
    /*
     * Contract: a group inside the root needs the tree body (`needsRuleTree`, audit row 1).
     * Given a, b and c are marked and b, c are wrapped in an OR group
     * When the screen saves
     * Then the body is `{ rule: A AND (B OR C) }`, with no `mode` nor `prerequisite_node_ids`.
     */
    it('sends A AND (B OR C) as { rule } with element_id leaves and no flat fields', () => {
      const choice = screenChoiceOf(groupedDraft(['a', 'b', 'c'], ['b', 'c'], 'OR'));

      const expected: Wire<BackendRuleTreeRequest> = {
        rule: {
          op: 'AND',
          operands: [
            { element_id: 'a' },
            { op: 'OR', operands: [{ element_id: 'b' }, { element_id: 'c' }] },
          ],
        },
      };
      expect(choice.prerequisiteIds).toEqual(['a', 'b', 'c']);
      expect(nodeWireOf(choice)).toEqual(expected);
    });

    /*
     * Contract: operands are re-sorted on save, leaves by course position and groups after the
     * leaves of their group; operand order is not preserved (audit row 3).
     * Given d is marked first, then c and b wrapped (in that order) in an OR group, then a
     * When the screen saves
     * Then the root lists a, d and then the group, and the group lists b before c.
     */
    it('orders leaves by course position and puts groups after the leaves of their group', () => {
      const draft = addDraftLeaf(groupedDraft(['d', 'c', 'b'], ['c', 'b'], 'OR'), 'a');

      const choice = screenChoiceOf(draft);

      const expected: Wire<BackendRuleTreeRequest> = {
        rule: {
          op: 'AND',
          operands: [
            { element_id: 'a' },
            { element_id: 'd' },
            { op: 'OR', operands: [{ element_id: 'b' }, { element_id: 'c' }] },
          ],
        },
      };
      expect(nodeWireOf(choice)).toEqual(expected);
    });

    /*
     * Contract: `toBackendRule` writes `min_xp` on whichever group carries it (audit row 6). For
     * a node root this is NOT verified against the backend: the DTO and the model only document
     * it for the unit root, so this pins the current frontend body only.
     * Given fixture E: A AND (B OR C) with 200 XP typed on the root
     * When the screen saves the node rule
     * Then `min_xp: 200` travels on the root group of `{ rule }`.
     */
    it('sends fixture E, A AND (B OR C) with 200 XP, with min_xp on the root group', () => {
      const draft = setDraftMinXp(groupedDraft(['a', 'b', 'c'], ['b', 'c'], 'OR'), 0, '200');

      const expected: Wire<BackendRuleTreeRequest> = {
        rule: {
          op: 'AND',
          operands: [
            { element_id: 'a' },
            { op: 'OR', operands: [{ element_id: 'b' }, { element_id: 'c' }] },
          ],
          min_xp: 200,
        },
      };
      expect(nodeWireOf(screenChoiceOf(draft))).toEqual(expected);
    });

    /*
     * Contract: an explicit 0 is kept and makes the rule a tree (`needsRuleTree`, audit row 7).
     * Whether the backend stores 0 apart from "no minimum" is unverified; this pins the body.
     * Given a and b are marked and the root minimum is typed as 0
     * When the screen saves
     * Then the tree body goes with `min_xp: 0`, not the flat body.
     */
    it('sends min_xp: 0 as a tree, distinct from no minimum', () => {
      const choice = screenChoiceOf(setDraftMinXp(draftOf('a', 'b'), 0, '0'));

      const expected: Wire<BackendRuleTreeRequest> = {
        rule: { op: 'AND', operands: [{ element_id: 'a' }, { element_id: 'b' }], min_xp: 0 },
      };
      expect(nodeWireOf(choice)).toEqual(expected);
    });

    /*
     * Contract: a blank minimum means none, so no `min_xp` key at all (`parseMinXp`, audit row 7).
     * Given b and c are wrapped in an OR group whose minimum was typed and then cleared
     * When the screen saves
     * Then no group of the wire tree has a `min_xp` key.
     */
    it('omits min_xp entirely when the minimum is blank', () => {
      const typed = setDraftMinXp(groupedDraft(['a', 'b', 'c'], ['b', 'c'], 'OR'), 1, '50');
      const draft = setDraftMinXp(typed, 1, '  ');

      const wire = nodeWireOf(screenChoiceOf(draft));

      expect(JSON.stringify(wire)).not.toContain('min_xp');
    });

    /*
     * Contract: an empty nested group is dropped even when it carries a minimum XP (audit row 5,
     * "Not supported", and lossy behavior #2): the threshold is lost, not sent.
     * Given a and b are marked and an empty group with 150 XP typed was added
     * When the screen saves
     * Then the body is the flat one, without that group nor its `min_xp`.
     */
    it('drops an empty nested group even when it carries a minimum XP', () => {
      const withGroup = addEmptyDraftGroup(draftOf('a', 'b'), 0, 'AND');
      const draft = setDraftMinXp(withGroup?.draft ?? emptyRequirementDraft(), 1, '150');

      const expected: Wire<BackendRulesRequest> = {
        mode: 'AND',
        prerequisite_node_ids: ['a', 'b'],
      };
      expect(nodeWireOf(screenChoiceOf(draft))).toEqual(expected);
    });

    /*
     * Contract: a nested group with one operand stays a group (only its operator collapses to
     * AND), so the rule is still nested and goes as a tree. Backend acceptance of a one-operand
     * group is unverified (audit row 1 covers the shallow tree in general).
     * Given a and b are marked and only b is wrapped in an OR group
     * When the screen saves
     * Then the tree body carries `{ op: 'AND', operands: [b] }` inside the root.
     */
    it('keeps a nested group with a single requirement as a group, so it still goes as a tree', () => {
      const choice = screenChoiceOf(groupedDraft(['a', 'b'], ['b'], 'OR'));

      const expected: Wire<BackendRuleTreeRequest> = {
        rule: {
          op: 'AND',
          operands: [{ element_id: 'a' }, { op: 'AND', operands: [{ element_id: 'b' }] }],
        },
      };
      expect(nodeWireOf(choice)).toEqual(expected);
    });

    /*
     * Contract (current code): `draftToRule` drops only the empty groups directly under the root.
     * «Crear grupo» nests the new group in the active one, so pressing it twice in the graph editor
     * builds group 2 inside group 1; both empty, they are sent, and `validateRule` flags the body.
     * Given a and b are marked, then two empty groups are created one inside the other
     * When the screen saves
     * Then the tree body carries an empty group two levels deep (too-deep and empty-group).
     */
    it('sends an empty group nested inside another group: only root-level empty groups drop', () => {
      const first = addEmptyDraftGroup(draftOf('a', 'b'), 0, 'OR');
      const second = addEmptyDraftGroup(first?.draft ?? emptyRequirementDraft(), 1, 'OR');

      const choice = screenChoiceOf(second?.draft ?? emptyRequirementDraft());

      const expected: Wire<BackendRuleTreeRequest> = {
        rule: {
          op: 'AND',
          operands: [
            { element_id: 'a' },
            { element_id: 'b' },
            // Group 1, kept because it holds one operand: the empty group 2.
            { op: 'AND', operands: [{ op: 'AND', operands: [] }] },
          ],
        },
      };
      expect(second?.groupId).toBe(2);
      expect(nodeWireOf(choice)).toEqual(expected);
      expect(validateRule(choice.rule ?? { op: 'AND', operands: [] }).map(i => i.code)).toEqual([
        'too-deep',
        'empty-group',
      ]);
    });

    /*
     * Audit mismatch: row 5 and "Lossy" #2 state that `draftToRule` drops every empty nested group
     * (and `addSubgroup` in the graph editor says an empty group "is never sent as such"), but the
     * code only filters the root's direct children: see the test above.
     */
    it.todo(
      'drop empty groups at any depth in draftToRule (or block the save), as audit row 5 says: today an empty group two levels deep reaches PATCH /nodes/{id}/rules and the backend answers 400',
    );
  });

  /**
   * Unit rules (HU-58) share the tree shape but not the flat one: the flat body names
   * `prerequisite_section_ids` (DTO `BackendSectionRulesRequest`), and only the unit root is
   * documented to take `min_xp`, even with no unit required (port `updateSectionRuleTree`).
   */
  describe('unit rules (BackendSectionRulesRequest / BackendRuleTreeRequest)', () => {
    /*
     * Contract: a flat unit rule is `{ mode, prerequisite_section_ids }` (DTO
     * `BackendSectionRulesRequest`, audit row 1).
     * Given units b and a are marked (in that order) under an OR root
     * When the prerequisites screen saves the unit
     * Then the body names `prerequisite_section_ids`, never `prerequisite_node_ids`.
     */
    it('sends a flat unit rule as mode + prerequisite_section_ids', () => {
      const choice = screenChoiceOf(setDraftOp(draftOf('b', 'a'), 0, 'OR'));

      const expected: Wire<BackendSectionRulesRequest> = {
        mode: 'OR',
        prerequisite_section_ids: ['a', 'b'],
      };
      expect(unitWireOf(choice)).toEqual(expected);
    });

    /*
     * Contract: units plus a minimum XP go as `{ rule }` with `min_xp` on the root (port
     * `updateSectionRuleTree`). The backend may still answer 400 `rule.min-xp-not-enforced`
     * until roadmap PR 268 (audit row 6).
     * Given unit a is marked and 500 XP is typed on the root
     * When the prerequisites screen saves the unit
     * Then the body is `{ rule: { op: 'AND', operands: [a], min_xp: 500 } }`.
     */
    it('sends units plus a minimum XP as { rule } with min_xp on the root', () => {
      const choice = screenChoiceOf(setDraftMinXp(draftOf('a'), 0, '500'));

      const expected: Wire<BackendRuleTreeRequest> = {
        rule: { op: 'AND', operands: [{ element_id: 'a' }], min_xp: 500 },
      };
      expect(unitWireOf(choice)).toEqual(expected);
    });

    /*
     * Contract: an empty root with `min_xp` is the XP-only unit rule, documented for units only
     * (port `updateSectionRuleTree`, audit rows 5 and 6).
     * Given no unit is marked and 300 XP is typed on the root
     * When the prerequisites screen saves the unit
     * Then the body is `{ rule: { op: 'AND', operands: [], min_xp: 300 } }`.
     */
    it('sends an XP-only unit rule as an empty root with min_xp', () => {
      const choice = screenChoiceOf(setDraftMinXp(emptyRequirementDraft(), 0, '300'));

      const expected: Wire<BackendRuleTreeRequest> = {
        rule: { op: 'AND', operands: [], min_xp: 300 },
      };
      expect(choice.prerequisiteIds).toEqual([]);
      expect(unitWireOf(choice)).toEqual(expected);
    });
  });

  /**
   * Leaves are untyped: `{ element_id }` only, the kind implied by the owner (node rules list
   * nodes, unit rules list units). Audit row 2 marks typed leaves (`element_type`, backend #331)
   * as Unknown; a typed leaf would need a new DTO field, so this pins its absence.
   */
  describe('rule leaves (BackendRuleLeaf)', () => {
    /*
     * Contract: `toBackendRule` writes `{ elementId }` and nothing else (audit row 2).
     * Given a combined rule with leaves in the root and in a group
     * When it is put on the wire
     * Then every leaf has exactly one key, `element_id`.
     */
    it('never types a leaf: element_id is the only key of every leaf', () => {
      const wire = nodeWireOf(screenChoiceOf(groupedDraft(['a', 'b', 'c'], ['b', 'c'], 'OR')));
      const leafKeys: string[][] = [];
      const visit = (operand: Record<string, unknown>): void => {
        const operands = operand['operands'];
        if (Array.isArray(operands)) {
          for (const child of operands) visit(child as Record<string, unknown>);
        } else {
          leafKeys.push(Object.keys(operand));
        }
      };

      visit((wire as { rule: Record<string, unknown> }).rule);

      expect(leafKeys).toEqual([['element_id'], ['element_id'], ['element_id']]);
    });
  });

  /**
   * The read side of the same wire shape (`fromBackendRule`, after the response interceptor
   * camelCases it): what the editor shows after a reload, and therefore what it re-sends on the
   * next save. Lossy reads listed in the audit ("Lossy frontend behavior found during the audit",
   * items 1 and 3) are pinned as they are today.
   */
  describe('reading the wire rule back (fromBackendRule)', () => {
    /*
     * Contract: the tree the front sends is the tree it reads (audit row 1 round-trip).
     * Given fixture E as sent on the wire, echoed back by the backend
     * When the editor reads it and saves it again without changes
     * Then it reads the same rule and re-sends exactly the same body.
     */
    it('reads back exactly the tree it sent, so an unchanged rule is re-sent unchanged', () => {
      const draft = setDraftMinXp(groupedDraft(['a', 'b', 'c'], ['b', 'c'], 'OR'), 0, '200');
      const sent = screenChoiceOf(draft);
      const wire = nodeWireOf(sent) as { rule: unknown };

      const read = readBack(wire.rule);
      const reopened = draftFromRule(read ?? { op: 'AND', operands: [] }, new Set(['a', 'b', 'c']));

      expect(read).toEqual(sent.rule);
      expect(reopened.invalid).toEqual([]);
      expect(nodeWireOf(screenChoiceOf(reopened.draft))).toEqual(wire);
    });

    /*
     * Contract: `min_xp: null` reads as no minimum, so it is not re-sent (lossy behavior #3; the
     * backend's null vs absent semantics are unverified, audit row 7).
     * Given the backend answers a flat group with `min_xp: null`
     * When the editor reads it
     * Then the rule has no `minXp` and needs no tree.
     */
    it('reads min_xp: null as no minimum', () => {
      const read = readBack({ op: 'OR', operands: [{ element_id: 'a' }], min_xp: null });

      expect(read).toEqual({ op: 'OR', operands: [{ elementId: 'a' }] });
      expect(read && needsRuleTree(read)).toBe(false);
    });

    /*
     * Contract: a leaf keeps only `elementId`; any other key the backend adds is dropped on read
     * and the leaf is re-sent untyped (audit row 2, lossy behavior #1).
     * Given the backend answers a leaf with `element_type: 'NODE'` (backend #331, unverified)
     * When the editor reads it
     * Then the leaf is `{ elementId }` only.
     */
    it('drops an element_type the backend may add to a leaf', () => {
      const read = readBack({ op: 'AND', operands: [{ element_id: 'a', element_type: 'NODE' }] });

      expect(read).toEqual({ op: 'AND', operands: [{ elementId: 'a' }] });
    });

    /*
     * Contract: an unknown shape makes the whole rule unreadable instead of half-read, so the
     * caller falls back to the flat fields (`fromBackendRule` doc comment).
     * Given a leaf that asks for XP, or a negative minimum on a group
     * When the editor reads them
     * Then both read as no rule (undefined).
     */
    it('refuses shapes it does not know: a leaf with min_xp, a negative minimum', () => {
      expect(readBack({ op: 'AND', operands: [{ element_id: 'a', min_xp: 10 }] })).toBeUndefined();
      expect(readBack({ op: 'AND', operands: [{ element_id: 'a' }], min_xp: -5 })).toBeUndefined();
    });

    /*
     * Contract (current code): reads accept any depth (`readRule`); `validateRule` flags more than
     * one nested level (`MAX_RULE_NESTING`), but the two screens never call it before saving, so
     * reopening and saving re-sends the deeper tree as read (backend limit unknown, audit row 4).
     * Given the backend answers A AND (B OR (C AND D))
     * When the prerequisites screen reopens it and saves it unchanged
     * Then the same deeper tree goes back on the wire, although `validateRule` says `too-deep`.
     */
    it('re-sends a deeper saved tree unchanged, although validateRule flags it too-deep', () => {
      const wire = {
        op: 'AND',
        operands: [
          { element_id: 'a' },
          {
            op: 'OR',
            operands: [
              { element_id: 'b' },
              { op: 'AND', operands: [{ element_id: 'c' }, { element_id: 'd' }] },
            ],
          },
        ],
      };

      const read = readBack(wire) ?? { op: 'AND', operands: [] };
      const reopened = draftFromRule(read, new Set(['a', 'b', 'c', 'd']));

      expect(validateRule(read).map(issue => issue.code)).toEqual(['too-deep']);
      expect(nodeWireOf(screenChoiceOf(reopened.draft))).toEqual({ rule: wire });
    });

    /*
     * Audit mismatch: row 4 says a deeper saved tree "is shown but the editor would refuse to save
     * it unchanged"; only the rules wizard (`unsupported()`) shows it read-only. The graph editor
     * and the prerequisites screen re-send it (test above): the backend decides (`rule.too-deep`).
     */
    it.todo(
      'refuse (or flag) a rule deeper than MAX_RULE_NESTING before saving from the graph editor and the prerequisites screen, as audit row 4 assumes',
    );
  });
});
