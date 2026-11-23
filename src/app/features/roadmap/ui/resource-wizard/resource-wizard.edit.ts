import type { TeacherIndexingNotice } from '../../../courses/data-access/course-content-indexing';
import type { Activity } from '../../data-access/roadmap/roadmap.models';

import {
  emptyAvailability,
  type AvailabilityDraft,
  type RequirementDraft,
  type ResourceDraft,
  type ResourceKind,
  type TextFormat,
} from './resource-wizard.state';

/**
 * What the editor of one resource starts from: the resource as Courses holds it and the reading node
 * that reads it, with the availability and the requirement the node has now. The parent builds it
 * from the list of the unit; the wizard never reads the store to show what was saved.
 */
export interface ResourceEditTarget {
  /** Row of the unit list the resource belongs to; the «Así queda» panel marks it. */
  readonly rowKey: string;
  /** Courses content of the resource. */
  readonly contentId: string;
  readonly kind: ResourceKind;
  readonly title: string;
  readonly description: string;
  /** Address of a link or a video; empty for the other kinds. */
  readonly url: string;
  /** Format of a text resource; ignored for the other kinds. */
  readonly textFormat: TextFormat;
  /** The reading node of the resource, or null when no node reads it yet. */
  readonly node: Activity | null;
  readonly availability: AvailabilityDraft;
  readonly requirement: RequirementDraft;
  /** Why the AI tutor could not use the material; the edit shows it so the replacement fixes it. */
  readonly indexingNotice?: TeacherIndexingNotice | null;
}

/** The draft the wizard shows in edit mode, once the text of a text resource is read. */
export interface ResourceEditSeed {
  readonly rowKey: string;
  /** The title the resource has in Courses: the hint says the map changes when it differs. */
  readonly originalTitle: string;
  readonly draft: ResourceDraft;
  readonly availability: AvailabilityDraft;
  readonly requirement: RequirementDraft;
}

/** The draft of a resource as it is in Courses, before the teacher changes anything. */
export function draftOfTarget(target: ResourceEditTarget, text = ''): ResourceDraft {
  const isText = target.kind === 'text';
  return {
    kind: target.kind,
    title: target.title,
    description: target.description,
    file: null,
    linkUrl: target.kind === 'link' ? target.url : '',
    videoUrl: target.kind === 'video' ? target.url : '',
    textFormat: target.textFormat,
    markdown: isText && target.textFormat === 'markdown' ? text : '',
    html: isText && target.textFormat === 'html' ? text : '',
    interactiveHtml: isText && target.textFormat === 'interactive' ? text : '',
  };
}

/** Availability of a node as the wizard shows it: the local days of its window. */
export function availabilityOfWindow(
  availableFrom: string | undefined,
  availableUntil: string | undefined,
): AvailabilityDraft {
  if (!availableFrom) return emptyAvailability();
  if (!availableUntil) return { kind: 'from', from: dayOfIso(availableFrom), to: '' };
  return { kind: 'range', from: dayOfIso(availableFrom), to: dayOfIso(availableUntil) };
}

/**
 * Requirement of a node as the wizard shows it, from the ids it requires now. Only those ids are
 * saved, not the option chosen, so a node that requires just the one before it reads as «seguir el
 * orden de la unidad»: the same requirement. That one is kept marked in the list of «Recursos que
 * elijo», so switching to it shows what the requirement is and not an empty choice.
 */
export function requirementOfIds(
  ids: readonly string[],
  previousId: string | undefined,
): RequirementDraft {
  if (ids.length === 0) return { kind: 'none', picked: [] };
  if (previousId && ids.length === 1 && ids[0] === previousId) {
    return { kind: 'order', picked: [previousId] };
  }
  return { kind: 'pick', picked: [...ids] };
}

/** Whether two availabilities mean the same window (dates count only for the kinds that use them). */
export function sameAvailability(left: AvailabilityDraft, right: AvailabilityDraft): boolean {
  if (left.kind !== right.kind) return false;
  if (left.kind === 'always') return true;
  if (left.from !== right.from) return false;
  return left.kind === 'from' || left.to === right.to;
}

/** Whether two requirements ask for the same resources (the ids only count for «Recursos que elijo»). */
export function sameRequirement(left: RequirementDraft, right: RequirementDraft): boolean {
  if (left.kind !== right.kind) return false;
  if (left.kind !== 'pick') return true;
  const a = [...left.picked].sort();
  const b = [...right.picked].sort();
  return a.length === b.length && a.every((id, index) => id === b[index]);
}

/** The reading node of the resource that comes right before `nodeId` in its unit, if any. */
export function previousNodeIn(
  activities: readonly Activity[],
  nodeId: string,
  canPrecede: (activity: Activity) => boolean,
): Activity | undefined {
  const index = activities.findIndex(activity => activity.id === nodeId);
  return activities.slice(0, Math.max(index, 0)).filter(canPrecede).at(-1);
}

/** Local day (`yyyy-mm-dd`) of an ISO instant, as the date fields read it. */
function dayOfIso(iso: string): string {
  const date = new Date(iso);
  const pad = (value: number): string => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
