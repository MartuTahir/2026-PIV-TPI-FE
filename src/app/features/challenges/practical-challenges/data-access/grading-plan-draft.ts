/**
 * Checks, change counting and sidebar rows of a grading plan draft. Pure: the tab owns the draft.
 */
import { snakeToCamel } from '../../../../core/utils/case-converter.util';

import { GradingPlanDocument, GradingPlanItem, planWeightsTotal } from './grading-plan.models';
import { roundWeight } from './llm-grading-rubric.models';
import { PlanItem } from './plan-items';
import { RubricIssue } from './rubric-document.models';

/** Tones the sidebar tells the items apart with. */
const TONES = 9;

/** A problem of the plan, placed where the teacher can fix it. */
export interface PlanIssue {
  /** `plan` belongs to no row; `item` and `section` carry the index in their list. */
  readonly target: 'plan' | 'item' | 'threshold' | 'section';
  readonly index: number | null;
  /** Field of the row (`weight`, `minimum`, `label`, `description`, `params`, `title`, `content`). */
  readonly field: string | null;
  /** Key under `rubricAuthoring.gradingPlan.validation`, or `server` for a backend answer. */
  readonly key: string;
  readonly params?: Readonly<Record<string, string | number>>;
  /** Backend code of a `server` issue, to pick its text. */
  readonly code?: string;
}

const inRange = (value: number): boolean => Number.isFinite(value) && value >= 0 && value <= 100;

/**
 * The checks the backend makes before it answers a generic 400, so each reason shows next to its
 * field: weights, total, unique ids, texts of AI items, minimums and the threshold.
 * @param document the plan as it would be sent
 * @returns every issue found, in the order the screen shows them; empty when it can be saved
 */
export function validatePlan(document: GradingPlanDocument): readonly PlanIssue[] {
  const issues: PlanIssue[] = [];
  const add = (
    target: PlanIssue['target'],
    index: number | null,
    field: string | null,
    key: string,
    params?: PlanIssue['params'],
  ): void => {
    issues.push({ target, index, field, key, params });
  };

  if (document.items.length === 0) add('plan', null, null, 'noItems');
  if (!inRange(document.passingThreshold)) add('threshold', null, null, 'thresholdRange');

  const ids = new Set<string>();
  document.items.forEach((entry, index) => {
    if (ids.has(entry.itemId)) add('item', index, null, 'duplicateItem');
    ids.add(entry.itemId);
    if (!(entry.weight > 0 && entry.weight <= 100)) add('item', index, 'weight', 'weightRange');
    else if (roundWeight(entry.weight) !== entry.weight)
      add('item', index, 'weight', 'weightDecimals');
    if (!Number.isInteger(entry.priority) || entry.priority < 1) {
      add('item', index, 'priority', 'priorityInvalid');
    }
    if (entry.minimum !== null && !inRange(entry.minimum))
      add('item', index, 'minimum', 'minimumRange');
    if (entry.source === 'NON_DETERMINISTIC') {
      if (!entry.configuration.label.trim()) add('item', index, 'label', 'labelRequired');
      if (!entry.configuration.description.trim()) {
        add('item', index, 'description', 'descriptionRequired');
      }
    }
  });

  const total = planWeightsTotal(document.items);
  if (document.items.length > 0 && total !== 100) add('plan', null, null, 'weightTotal', { total });

  document.instructionSections.forEach((section, index) => {
    if (!section.title.trim()) add('section', index, 'title', 'sectionTitleRequired');
    if (!section.content.trim()) add('section', index, 'content', 'sectionContentRequired');
  });
  return issues;
}

const ITEM_PATH = /^document\.items\[(\d+)\](?:\.(.+))?$/;
const SECTION_PATH = /^document\.instruction_sections\[(\d+)\](?:\.(.+))?$/;

/** The field a path remainder names: `configuration.label` is the `label` field. */
function fieldOf(rest: string | undefined): string | null {
  if (!rest) return null;
  const parts = rest.split('.').map(part => snakeToCamel(part.replace(/\[\d+\]/g, '')));
  return parts[0] === 'configuration' ? (parts[1] ?? null) : parts[0];
}

/**
 * Places the `errors[]` of a `VALIDATION_ERROR` answer on the row and field of their path
 * (`document.items[0].weight`).
 */
export function locateServerIssues(errors: readonly RubricIssue[]): readonly PlanIssue[] {
  return errors.map((error): PlanIssue => {
    const base = { key: 'server', code: error.code };
    const item = ITEM_PATH.exec(error.field);
    if (item) {
      return { ...base, target: 'item', index: Number(item[1]), field: fieldOf(item[2]) };
    }
    const section = SECTION_PATH.exec(error.field);
    if (section) {
      return { ...base, target: 'section', index: Number(section[1]), field: fieldOf(section[2]) };
    }
    if (error.field === 'document.passing_threshold') {
      return { ...base, target: 'threshold', index: null, field: null };
    }
    return { ...base, target: 'plan', index: null, field: null };
  });
}

const sameParams = (a: GradingPlanItem, b: GradingPlanItem): boolean =>
  JSON.stringify(a.configuration.params) === JSON.stringify(b.configuration.params);

/** How many things differ from the base document; the page shows it in its header. */
export function countPlanChanges(base: GradingPlanDocument, draft: GradingPlanDocument): number {
  let changed = base.passingThreshold !== draft.passingThreshold ? 1 : 0;

  const stored = new Map(base.items.map(entry => [entry.itemId, entry]));
  for (const entry of draft.items) {
    const original = stored.get(entry.itemId);
    if (!original) {
      changed++;
      continue;
    }
    stored.delete(entry.itemId);
    if (original.weight !== entry.weight) changed++;
    if (original.priority !== entry.priority) changed++;
    if (original.minimum !== entry.minimum) changed++;
    if (original.configuration.label !== entry.configuration.label) changed++;
    if (original.configuration.description !== entry.configuration.description) changed++;
    if (!sameParams(original, entry)) changed++;
  }
  changed += stored.size;

  const sections = new Map(base.instructionSections.map(section => [section.sectionId, section]));
  for (const section of draft.instructionSections) {
    const original = sections.get(section.sectionId);
    if (!original) {
      changed++;
      continue;
    }
    sections.delete(section.sectionId);
    if (original.title !== section.title) changed++;
    if (original.content !== section.content) changed++;
  }
  return changed + sections.size;
}

/** The two groups of the sidebar. */
export interface PlanNavGroups {
  readonly systemItems: readonly PlanItem[];
  /** The AI items followed by the fixed instructions row. */
  readonly aiItems: readonly PlanItem[];
}

/** Key of the sidebar row of an item. */
export const planItemKey = (itemId: string): string => `item:${itemId}`;

/**
 * Turns the plan into the rows of the sidebar.
 * @param document the draft
 * @param issues issues of the draft, from `validatePlan` or the backend
 */
export function planNavItems(
  document: GradingPlanDocument,
  issues: readonly PlanIssue[],
): PlanNavGroups {
  const flagged = (index: number): boolean =>
    issues.some(
      issue =>
        (issue.target === 'item' && issue.index === index) ||
        (issue.target === 'plan' && issue.key === 'weightTotal'),
    );
  const row = (entry: GradingPlanItem, index: number): PlanItem => {
    const dimension = entry.refType === 'DIMENSION';
    return {
      key: planItemKey(entry.itemId),
      family: entry.source === 'DETERMINISTIC' ? 'system' : 'ai',
      label: dimension
        ? `rubricAuthoring.dimensions.${entry.refId.toLowerCase()}`
        : entry.configuration.label || entry.refId,
      literal: !dimension,
      share: entry.weight,
      minimum: entry.minimum,
      applicable: true,
      hasIssues: flagged(index),
      tone: index % TONES,
    };
  };
  const rows = document.items.map(row);
  return {
    systemItems: rows.filter(entry => entry.family === 'system'),
    aiItems: [
      ...rows.filter(entry => entry.family === 'ai'),
      {
        key: 'instructions',
        family: 'ai',
        label: 'rubricAuthoring.plan.instructions',
        share: null,
        applicable: true,
        hasIssues: issues.some(issue => issue.target === 'section'),
        tone: 0,
        count: document.instructionSections.length,
      },
    ],
  };
}

/** What saving the plan will do, shown before the teacher saves. */
export interface PublishPreview {
  /** No item needs a prompt reviewed, so the saved version becomes the active one right away. */
  readonly activatesNow: boolean;
  /** AI items whose prompt has to be approved before the version activates. */
  readonly aiItemIds: readonly string[];
}

/** The backend activates in the same save unless an AI item has an unapproved prompt. */
export function publishPreview(document: GradingPlanDocument): PublishPreview {
  const aiItemIds = document.items
    .filter(entry => entry.source === 'NON_DETERMINISTIC')
    .map(entry => entry.itemId);
  return { activatesNow: aiItemIds.length === 0, aiItemIds };
}
