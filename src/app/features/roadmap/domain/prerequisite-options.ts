import type { GraphConnectionLink } from '../data-access/roadmap/generic-graph.models';
import { closesRequiresCycle } from '../data-access/roadmap/generic-graph.models';
import type { Activity, Connection, Section } from '../data-access/roadmap/roadmap.models';
import { isEditableActivity, withSubsections } from '../data-access/roadmap/roadmap.models';
import { combinedRuleOf, ruleLeaves } from './rule-tree';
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
  const links = requiresLinksOf(sections, connections);
  const elements: PrerequisiteOption[] = [];

  const blockedFor = (id: string, wouldCycle: boolean): boolean => wouldCycle && !saved.has(id);

  const build = (list: readonly Section[], parentPath: string): PrerequisiteSection[] =>
    list.map(section => {
      const element: PrerequisiteOption = {
        id: section.id,
        kind: 'section',
        name: section.name,
        path: parentPath,
        blocked: blockedFor(
          section.id,
          sectionHoldsNode(section, ownerNodeId) ||
            closesRequiresCycle(section.id, ownerNodeId, links),
        ),
      };
      elements.push(element);
      const nodes = section.activities
        .filter(
          activity =>
            activity.id !== ownerNodeId &&
            ((isEditableActivity(activity) && activity.isMandatory) || saved.has(activity.id)),
        )
        .map((activity): PrerequisiteOption => ({
          id: activity.id,
          kind: 'node',
          name: activity.name,
          path: '',
          blocked: blockedFor(activity.id, closesRequiresCycle(activity.id, ownerNodeId, links)),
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

/** Ids the rule may name: every offered element, sections included. */
export function optionIdsOf(options: PrerequisiteOptions): Set<string> {
  return new Set(options.elements.map(element => element.id));
}

/** Whether the rule names a section, i.e. only the tree form can say it. */
export function ruleNamesSection(
  options: PrerequisiteOptions,
  elementIds: readonly string[],
): boolean {
  const sections = new Set(
    options.elements.filter(element => element.kind === 'section').map(element => element.id),
  );
  return elementIds.some(id => sections.has(id));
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
  const grouped = node ? combinedRuleOf(node) : undefined;
  if (grouped) return new Set(ruleLeaves(grouped));
  return new Set(prerequisitesOf(connectionsWithoutBoundary(sections, connections), ownerNodeId));
}

/**
 * Every `requires` link the roadmap already has, so a new pick can never close a cycle: the node
 * edges, the rules of a node with groups and the rules of the units.
 */
function requiresLinksOf(
  sections: readonly Section[],
  connections: readonly Connection[],
): GraphConnectionLink[] {
  const links = new Map<string, GraphConnectionLink>();
  const add = (originId: string, destinationId: string): void => {
    links.set(`${originId}->${destinationId}`, {
      nodeOriginId: originId,
      nodeDestinationId: destinationId,
      relationType: 'REQUIRES',
    });
  };
  for (const connection of connectionsWithoutBoundary(sections, connections)) {
    add(connection.nodeOriginId, connection.nodeDestinationId);
  }
  for (const section of withSubsections(sections)) {
    const unitElements = section.rule
      ? ruleLeaves(section.rule)
      : (section.prerequisiteSectionIds ?? []);
    for (const elementId of unitElements) add(elementId, section.id);
    for (const activity of section.activities) {
      const grouped = combinedRuleOf(activity);
      for (const elementId of grouped ? ruleLeaves(grouped) : []) add(elementId, activity.id);
    }
  }
  return [...links.values()];
}

/** Whether the section holds the node, in itself or in any of its subsections. */
function sectionHoldsNode(section: Section, nodeId: string): boolean {
  return (
    section.activities.some((activity: Activity) => activity.id === nodeId) ||
    (section.subsections ?? []).some(child => sectionHoldsNode(child, nodeId))
  );
}

function joinPath(parent: string, name: string): string {
  return parent ? `${parent} › ${name}` : name;
}
