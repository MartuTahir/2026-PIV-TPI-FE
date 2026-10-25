import type { Activity, Connection, Section } from '../data-access/roadmap/roadmap.models';
import { isEditableActivity, withSubsections } from '../data-access/roadmap/roadmap.models';
import { ruleLeaves } from './rule-tree';

/** Typed identities prevent a section and a node with the same id from being conflated. */
export interface PrerequisiteRef {
  readonly kind: 'node' | 'section';
  readonly id: string;
}

export type PrerequisiteRejection =
  'missing' | 'self' | 'optional' | 'boundary' | 'containment' | 'cycle';

export interface PrerequisiteVerdict {
  readonly allowed: boolean;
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

interface IndexedNode {
  readonly activity: Activity;
  readonly sectionId: string;
}

/** Build once for a picker, then validate its candidates without depending on display order. */
export function prerequisitePolicy(
  sections: readonly Section[],
  connections: readonly Connection[],
): (owner: PrerequisiteRef, candidate: PrerequisiteRef) => PrerequisiteVerdict {
  const all = [
    ...new Map(withSubsections(sections).map(section => [section.id, section])).values(),
  ];
  const units = new Map(all.map(section => [section.id, section]));
  const nodes = new Map<string, IndexedNode>();
  const parents = new Map<string, string>();
  for (const section of all) {
    if (section.parentSectionId) parents.set(section.id, section.parentSectionId);
    for (const child of section.subsections ?? []) parents.set(child.id, section.id);
    for (const activity of section.activities)
      nodes.set(activity.id, { activity, sectionId: section.id });
  }
  const key = (ref: PrerequisiteRef): string => `${ref.kind}:${ref.id}`;
  const ancestorsOf = (sectionId: string): Set<string> => {
    const ancestors = new Set<string>();
    let current: string | undefined = sectionId;
    while (current !== undefined && !ancestors.has(current)) {
      ancestors.add(current);
      current = parents.get(current);
    }
    return ancestors;
  };
  const dependencies = new Map<string, Set<string>>();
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
  const dependents = new Map<string, string[]>();
  for (const [owner, targets] of dependencies) {
    for (const target of targets) {
      const list = dependents.get(target) ?? [];
      list.push(owner);
      dependents.set(target, list);
    }
  }
  const reachers = new Map<string, Set<string>>();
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
  const exists = (ref: PrerequisiteRef): boolean =>
    ref.kind === 'node' ? nodes.has(ref.id) : units.has(ref.id);
  const contains = (sectionId: string, ref: PrerequisiteRef): boolean => {
    const container = ref.kind === 'section' ? ref.id : nodes.get(ref.id)?.sectionId;
    return container !== undefined && ancestorsOf(container).has(sectionId);
  };
  return (owner, candidate) => {
    const reasons: PrerequisiteRejection[] = [];
    if (!exists(owner) || !exists(candidate)) return { allowed: false, reasons: ['missing'] };
    if (key(owner) === key(candidate)) reasons.push('self');
    if (candidate.kind === 'node') {
      const node = nodes.get(candidate.id)!.activity;
      if (!node.isMandatory) reasons.push('optional');
      if (!isEditableActivity(node)) reasons.push('boundary');
    }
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
