import { newNodeFromEditor } from '../entity-editor-dialog/editor-mappers';
import type { EditorResult } from '../entity-editor-dialog/entity-editor-dialog.component';
import type { NodeWizardResult } from './node-creation-wizard.component';
import type {
  EditableActivity,
  NodeType,
  RuleGroup,
  Section,
} from '../../data-access/roadmap/roadmap.models';
import { isEditableActivity } from '../../data-access/roadmap/roadmap.models';

/**
 * What the node creation assistant (HU-01) may create and where it may place it. It lives apart
 * from the component so the rules stay testable without Angular, and so there is one place that
 * says which types are editable.
 */

/** Node types the assistant offers: the editable catalog only. */
export const CREATABLE_NODE_TYPES: readonly NodeType[] = [
  'theory',
  'theoretical-challenge',
  'practical-challenge',
  'boss',
];

/**
 * Whether a value from the type selector is a type the assistant may create. A start/end boundary
 * (HU-64) is created by the system, so it is refused here: it never becomes a {@link NewActivity}.
 */
export function isCreatableNodeType(value: string | undefined): value is NodeType {
  return CREATABLE_NODE_TYPES.some(type => type === value);
}

/**
 * Nodes of a unit the assistant may place the new one around: the editable activities only. A
 * start/end boundary is not a valid position, since the system keeps it at the start or the end.
 */
export function insertionNodesOf(section: Section | undefined): EditableActivity[] {
  return (section?.activities ?? []).filter(isEditableActivity);
}

/** Maps the shared editor snapshot to the graph creation contract without side effects. */
export function nodeResultFromEditor(
  result: EditorResult,
  sectionId: string,
  position: string,
  defaultRule: RuleGroup,
): NodeWizardResult {
  return { sectionId, position, node: newNodeFromEditor(result), rule: result.rule ?? defaultRule };
}
