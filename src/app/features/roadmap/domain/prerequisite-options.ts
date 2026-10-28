import type { Connection, Section } from '../data-access/roadmap/roadmap.models';
import { isEditableActivity, withSubsections } from '../data-access/roadmap/roadmap.models';
import { ruleLeavesTyped } from './rule-tree';
import { prerequisitePolicy } from './prerequisite-policy';
import { connectionsWithoutBoundary, prerequisitesOf } from './unlock-rules';

/** What an element of the picker is: a node or a whole section (unit or subsection). */
export type PrerequisiteOptionKind = 'node' | 'section';

/** Something a node rule can require, as the picker lists it. */
export interface PrerequisiteOption {
  readonly id: string;
  readonly kind: PrerequisiteOptionKind;
  readonly name: string;
  /** Where it lives in the course, for the line under a section: its parent path, empty on a unit. */
  readonly path: string;
  /** Requiring it would close a cycle: shown, never pickable. A saved one stays pickable. */
  readonly blocked: boolean;
  /**
   * A row the picker shows but never opens nor picks. Not used for the unit of the node: a node
   * can require another node of its own unit, so that unit is `blocked` as a whole (it would ask
   * the node to wait for itself) but stays open, with its nodes pickable.
   */
  readonly self?: boolean;
}

/** A section of the picker with its own row, its nodes and its own subsections. */
export interface PrerequisiteSection {
  /** The section element: a unit or a subsection the rule can require as a whole. */
  readonly element: PrerequisiteOption;
  readonly nodes: readonly PrerequisiteOption[];
  readonly sections: readonly PrerequisiteSection[];
}

/** Everything the rules tab of the node editor offers, and the order the rule is saved in. */
export interface PrerequisiteOptions {
  readonly sections: readonly PrerequisiteSection[];
  /** Every offered element once, in course order: names, positions and the saved rule read it. */
  readonly elements: readonly PrerequisiteOption[];
}

/** The picker of a node without anything to offer (a new node, or one outside the roadmap). */
export const NO_PREREQUISITE_OPTIONS: PrerequisiteOptions = { sections: [], elements: [] };

/**
 * What the rule of a node can require, whatever the unit and the order (PR #1424): every mandatory
 * node of the course but the node itself, plus every unit and subsection as an element of its own.
 *
 * Excluded: boundary nodes (a start/end is system bookkeeping), optional nodes (the student is not
 * asked for them) and the node the rule belongs to. A candidate that would close a `requires`
 * cycle comes `blocked`, except a prerequisite saved before, which is always offered so it can be
 * taken out of the rule. A section that holds the node is blocked too: requiring it would ask the
 * node to be completed before itself.
 */
export function prerequisiteOptionsOf(
  sections: readonly Section[],
  connections: readonly Connection[],
  ownerNodeId: string,
): PrerequisiteOptions {
  const saved = savedElementsOf(sections, connections, ownerNodeId);
  const elements: PrerequisiteOption[] = [];
  const policy = prerequisitePolicy(sections, connections);
  const hasOwner = withSubsections(sections).some(section =>
    section.activities.some(node => node.id === ownerNodeId),
  );
  const savedKey = (kind: PrerequisiteOptionKind, id: string): string => `${kind}:${id}`;
  const blockedFor = (kind: PrerequisiteOptionKind, id: string): boolean => {
    const wouldReject = hasOwner
      ? !policy({ kind: 'node', id: ownerNodeId }, { kind, id }).allowed
      : false;
    return wouldReject && !saved.has(savedKey(kind, id));
  };

  const build = (list: readonly Section[], parentPath: string): PrerequisiteSection[] =>
    list.map(section => {
      const element: PrerequisiteOption = {
        id: section.id,
        kind: 'section',
        name: section.name,
        path: parentPath,
        blocked: blockedFor('section', section.id),
      };
      elements.push(element);
      const nodes = section.activities
        .filter(
          activity =>
            activity.id !== ownerNodeId &&
            ((isEditableActivity(activity) && activity.isMandatory) ||
              saved.has(savedKey('node', activity.id))),
        )
        .map((activity): PrerequisiteOption => ({
          id: activity.id,
          kind: 'node',
          name: activity.name,
          path: '',
          blocked: blockedFor('node', activity.id),
        }));
      elements.push(...nodes);
      return {
        element,
        nodes,
        sections: build(section.subsections ?? [], joinPath(parentPath, section.name)),
      };
    });

  return { sections: build(sections, ''), elements };
}

/**
 * What the rule of a node that does not exist yet can require. Same offer as for a saved node,
 * except that the unit (and every unit above it) the node is going to live in is blocked as a whole:
 * requiring the section that holds the node would ask it to be completed before itself. Its nodes
 * stay pickable, as a node may require another one of its own unit.
 */
export function prerequisiteOptionsForNewNode(
  sections: readonly Section[],
  connections: readonly Connection[],
  targetSectionId: string,
): PrerequisiteOptions {
  const options = prerequisiteOptionsOf(sections, connections, '');
  const holders = sectionChainTo(sections, targetSectionId);
  const block = (option: PrerequisiteOption): PrerequisiteOption =>
    holders.has(option.id) ? { ...option, blocked: true } : option;
  const walk = (list: readonly PrerequisiteSection[]): PrerequisiteSection[] =>
    list.map(section => ({
      element: block(section.element),
      nodes: section.nodes,
      sections: walk(section.sections),
    }));
  return { sections: walk(options.sections), elements: options.elements.map(block) };
}

/** Ids of the section with this id and of every section above it; empty when it is not there. */
function sectionChainTo(sections: readonly Section[], targetId: string): Set<string> {
  const chain = new Set<string>();
  const visit = (list: readonly Section[], path: readonly string[]): boolean =>
    list.some(section => {
      const here = [...path, section.id];
      if (section.id === targetId || visit(section.subsections ?? [], here)) {
        here.forEach(id => chain.add(id));
        return true;
      }
      return false;
    });
  visit(sections, []);
  return chain;
}

/** Name of the given element among the offered ones, or its id when the roadmap no longer has it. */
export function optionNameOf(options: PrerequisiteOptions, elementId: string): string {
  return options.elements.find(element => element.id === elementId)?.name ?? elementId;
}

/** A kind-qualified identity; node and section ids can coincide. */
export interface PrerequisiteReference {
  readonly id: string;
  readonly kind: PrerequisiteOptionKind;
}

/** Offered identities. The legacy overload preserves callers still using untyped draft ids. */
export function optionIdsOf(options: PrerequisiteOptions): Set<string>;
export function optionIdsOf(options: PrerequisiteOptions, typed: true): PrerequisiteReference[];
export function optionIdsOf(
  options: PrerequisiteOptions,
  typed?: true,
): Set<string> | PrerequisiteReference[] {
  return typed
    ? options.elements.map(({ id, kind }) => ({ id, kind }))
    : new Set(options.elements.map(element => element.id));
}

/** Whether the rule names a section. Typed identities do not confuse a node with the same id. */
export function ruleNamesSection(
  options: PrerequisiteOptions,
  elements: readonly (string | PrerequisiteReference)[],
): boolean {
  const sections = new Set(
    options.elements.filter(element => element.kind === 'section').map(element => element.id),
  );
  return elements.some(element =>
    typeof element === 'string' ? sections.has(element) : element.kind === 'section',
  );
}

/** A prerequisite saved on the node: the rule tree when it has one, its edges otherwise. */
function savedElementsOf(
  sections: readonly Section[],
  connections: readonly Connection[],
  ownerNodeId: string,
): Set<string> {
  const node = withSubsections(sections)
    .flatMap(section => section.activities)
    .find(activity => activity.id === ownerNodeId);
  if (node?.rule)
    return new Set(ruleLeavesTyped(node.rule, 'node').map(ref => `${ref.kind}:${ref.id}`));
  return new Set(
    prerequisitesOf(connectionsWithoutBoundary(sections, connections), ownerNodeId).map(
      id => `node:${id}`,
    ),
  );
}

function joinPath(parent: string, name: string): string {
  return parent ? `${parent} › ${name}` : name;
}
