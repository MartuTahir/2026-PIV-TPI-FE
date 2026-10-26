import type { Activity, Connection, Section } from '../data-access/roadmap/roadmap.models';
import { isEditableActivity, withSubsections } from '../data-access/roadmap/roadmap.models';
import { ruleLeaves } from './rule-tree';

/** Typed identities prevent a section and a node with the same id from being conflated. */
export interface PrerequisiteRef {
  /** A node (activity) or a section (a unit or one of its zones). */
  readonly kind: 'node' | 'section';
  /** Id of the node or section; only unique together with `kind`. */
  readonly id: string;
}

/**
 * Why the policy refuses a candidate as a prerequisite of an owner:
 * - `missing`: the owner or the candidate is not in the roadmap;
 * - `self`: the candidate is the owner;
 * - `optional`: the candidate node is not mandatory (mandatory content stays eligible, DEC-023);
 * - `boundary`: the candidate node is a START/END boundary (or untyped), which the system wires;
 * - `containment`: a section would require something it holds (a zone or a node inside it, at any
 *   depth), or something it holds would require that section;
 * - `cycle`: the candidate already depends on the owner, directly or transitively.
 */
export type PrerequisiteRejection =
  'missing' | 'self' | 'optional' | 'boundary' | 'containment' | 'cycle';

/** The policy's answer for one owner/candidate pair. */
export interface PrerequisiteVerdict {
  /** True exactly when `reasons` is empty. */
  readonly allowed: boolean;
  /**
   * Every reason that applies, in check order (self, optional, boundary, containment, cycle);
   * `missing` always comes alone. The first one is the primary reason shown to the teacher.
   */
  readonly reasons: readonly PrerequisiteRejection[];
}

/** Dictionary key of one reason, a fragment that completes «… cannot be a prerequisite: it …». */
export function prerequisiteReasonKey(reason: PrerequisiteRejection): string {
  return `prerequisitePolicy.reason.${reason}`;
}

/**
 * The primary reason in words, followed by how many other reasons apply, so a disabled candidate
 * always says why. `translate` is the caller's `I18nPort.t`; empty when nothing was refused.
 */
export function describePrerequisiteRejection(
  reasons: readonly PrerequisiteRejection[],
  translate: (key: string, params?: Record<string, string | number>) => string,
): string {
  if (reasons.length === 0) return '';
  const first = translate(prerequisiteReasonKey(reasons[0]));
  return reasons.length === 1
    ? first
    : translate('prerequisitePolicy.reasonList', { first, n: reasons.length - 1 });
}

/** A node of the roadmap with the section that lists it, indexed once per policy. */
interface IndexedNode {
  readonly activity: Activity;
  /** The unit or zone whose `activities` hold the node (not its ancestors). */
  readonly sectionId: string;
}

/**
 * Build once for a picker, then validate its candidates without depending on display order.
 *
 * The dependency graph it checks cycles on has one vertex per typed ref and an edge from an owner
 * to each thing it requires: the leaves of a node's saved rule, the legacy edges of an editable
 * node saved without a rule, the leaves of a section's rule (or its `prerequisiteSectionIds`), and
 * from each section to every mandatory editable node it holds at any depth. Display order,
 * coordinates and unit position never add an edge.
 *
 * @param sections Units of the roadmap; their zones may be listed or not, ids are deduplicated.
 * @param connections Roadmap edges; they only stand in for the rule of a node without one.
 * @returns A validator for `(owner, candidate)` pairs. An unknown owner or candidate yields
 *   `missing` alone; otherwise every reason that applies is listed ({@link PrerequisiteVerdict}).
 */
export function prerequisitePolicy(
  sections: readonly Section[],
  connections: readonly Connection[],
): (owner: PrerequisiteRef, candidate: PrerequisiteRef) => PrerequisiteVerdict {
  // Callers pass units with or without their zones flattened in; each section must appear once.
  const all = [
    ...new Map(withSubsections(sections).map(section => [section.id, section])).values(),
  ];
  const units = new Map(all.map(section => [section.id, section]));
  const nodes = new Map<string, IndexedNode>();
  const parents = new Map<string, string>();
  // The parent link is read from both sides, since a section may carry only `parentSectionId` or
  // only be listed in its parent's `subsections`.
  for (const section of all) {
    if (section.parentSectionId) parents.set(section.id, section.parentSectionId);
    for (const child of section.subsections ?? []) parents.set(child.id, section.id);
    for (const activity of section.activities)
      nodes.set(activity.id, { activity, sectionId: section.id });
  }
  /** Graph vertex of a ref: the kind prefix keeps a node and a section with the same id apart. */
  const key = (ref: PrerequisiteRef): string => `${ref.kind}:${ref.id}`;
  /** The section itself and every ancestor; a repeated id ends the walk, so a loop cannot hang. */
  const ancestorsOf = (sectionId: string): Set<string> => {
    const ancestors = new Set<string>();
    let current: string | undefined = sectionId;
    while (current !== undefined && !ancestors.has(current)) {
      ancestors.add(current);
      current = parents.get(current);
    }
    return ancestors;
  };
  /** Owner key → keys of what it requires directly. */
  const dependencies = new Map<string, Set<string>>();
  /** Records that `owner` requires `prerequisite` directly. */
  const add = (owner: PrerequisiteRef, prerequisite: PrerequisiteRef): void => {
    const ownerKey = key(owner);
    const targets = dependencies.get(ownerKey) ?? new Set<string>();
    targets.add(key(prerequisite));
    dependencies.set(ownerKey, targets);
  };
  // Existing wire leaves are untyped: their kind follows their owner until the adapter
  // explicitly supports mixed references. Never guess a leaf's type from its identifier.
  for (const { activity } of nodes.values()) {
    if (activity.rule) {
      for (const id of ruleLeaves(activity.rule)) {
        add({ kind: 'node', id: activity.id }, { kind: 'node', id });
      }
    }
  }
  for (const connection of connections) {
    const source = nodes.get(connection.nodeOriginId)?.activity;
    const target = nodes.get(connection.nodeDestinationId)?.activity;
    if (!source || !target || !isEditableActivity(source) || !isEditableActivity(target)) continue;
    // A saved tree is authoritative; projected/legacy edges must not add stale dependencies.
    if (!target.rule) {
      add({ kind: 'node', id: target.id }, { kind: 'node', id: source.id });
    }
  }
  for (const section of all) {
    // As for nodes, a saved tree is authoritative over the legacy flat list of required sections.
    const ids = section.rule ? ruleLeaves(section.rule) : (section.prerequisiteSectionIds ?? []);
    for (const id of ids) add({ kind: 'section', id: section.id }, { kind: 'section', id });
    // Completing a section includes its mandatory descendants. This detects cycles that
    // traverse a section requirement and a node prerequisite without making layout an edge.
    for (const { activity, sectionId } of nodes.values()) {
      if (
        activity.isMandatory &&
        isEditableActivity(activity) &&
        ancestorsOf(sectionId).has(section.id)
      ) {
        add({ kind: 'section', id: section.id }, { kind: 'node', id: activity.id });
      }
    }
  }
  // A picker validates every candidate against one owner: walking the reversed graph once per
  // owner makes each cycle check O(1) instead of one depth-first search per candidate.
  /** Prerequisite key → keys of the owners that require it directly (the reversed graph). */
  const dependents = new Map<string, string[]>();
  for (const [owner, targets] of dependencies) {
    for (const target of targets) {
      const list = dependents.get(target) ?? [];
      list.push(owner);
      dependents.set(target, list);
    }
  }
  /** Memo of {@link reachersOf}, filled lazily per target. */
  const reachers = new Map<string, Set<string>>();
  /** Every key that depends on `target` directly or transitively, `target` itself included. */
  const reachersOf = (target: string): Set<string> => {
    const cached = reachers.get(target);
    if (cached) return cached;
    const found = new Set<string>([target]);
    const pending = [target];
    while (pending.length > 0) {
      for (const owner of dependents.get(pending.pop()!) ?? []) {
        if (!found.has(owner)) {
          found.add(owner);
          pending.push(owner);
        }
      }
    }
    reachers.set(target, found);
    return found;
  };
  /** Whether `start` already depends on `target`, directly or transitively. */
  const reaches = (start: string, target: string): boolean => reachersOf(target).has(start);
  /** Whether the ref names a node or a section of this roadmap, looked up by its own kind. */
  const exists = (ref: PrerequisiteRef): boolean =>
    ref.kind === 'node' ? nodes.has(ref.id) : units.has(ref.id);
  /**
   * Whether `sectionId` holds the ref: it is the ref's own section (for a node, the one listing it)
   * or one of that section's ancestors. False for an unknown node.
   */
  const contains = (sectionId: string, ref: PrerequisiteRef): boolean => {
    const container = ref.kind === 'section' ? ref.id : nodes.get(ref.id)?.sectionId;
    return container !== undefined && ancestorsOf(container).has(sectionId);
  };
  return (owner, candidate) => {
    const reasons: PrerequisiteRejection[] = [];
    // Without both refs there is nothing to inspect, so `missing` is the only reason given.
    if (!exists(owner) || !exists(candidate)) return { allowed: false, reasons: ['missing'] };
    if (key(owner) === key(candidate)) reasons.push('self');
    if (candidate.kind === 'node') {
      const node = nodes.get(candidate.id)!.activity;
      if (!node.isMandatory) reasons.push('optional');
      if (!isEditableActivity(node)) reasons.push('boundary');
    }
    // Containment and cycle are skipped for `self`: a ref trivially holds and reaches itself.
    if (
      key(owner) !== key(candidate) &&
      ((candidate.kind === 'section' && contains(candidate.id, owner)) ||
        (owner.kind === 'section' && contains(owner.id, candidate)))
    )
      reasons.push('containment');
    if (key(owner) !== key(candidate) && reaches(key(candidate), key(owner))) reasons.push('cycle');
    return { allowed: reasons.length === 0, reasons };
  };
}
