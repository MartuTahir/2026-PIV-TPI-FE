import {
  GradingPlanDocument,
  GradingPlanItem,
  PLAN_DEFAULT_THRESHOLD,
  PlanCatalogCriterion,
  adjustPlanWeights,
  newCatalogItem,
  newDimensionItem,
} from './grading-plan.models';
import { LlmGradingInstructionSection } from './llm-grading-rubric.models';
import { CriteriaPreset } from './rubric-document.models';

/**
 * Translates a legacy level preset (`GET /criteria-presets`) into a plan: the dimensions the plan
 * knows and the enabled criteria the language can grade, with the real share of the final grade
 * the backend computed, scaled so the weights add up to exactly 100 (performance is not part of
 * the plan, so its share is spread over the rest). The correctness threshold of the preset becomes
 * the minimum of the correctness item. Replaces every item; the instruction sections stay.
 * @param preset the ready-made rubric
 * @param language language of the challenge
 * @param applicable dimensions the language weighs, lowercase
 * @param catalog criteria of the catalog that apply to the language
 * @param sections private instructions to keep
 */
export function planFromPreset(
  preset: CriteriaPreset,
  language: string,
  applicable: readonly string[],
  catalog: readonly PlanCatalogCriterion[],
  sections: readonly LlmGradingInstructionSection[],
): GradingPlanDocument {
  const { rubric, effectiveWeights } = preset.rubric;
  const used: string[] = [];
  const items: GradingPlanItem[] = [];
  const push = (entry: GradingPlanItem, weight: number): void => {
    if (weight <= 0) return;
    used.push(entry.itemId);
    items.push({ ...entry, weight });
  };

  const dimensions = [
    ['correctness', 'CORRECTNESS'],
    ['complexity', 'COMPLEXITY'],
    ['style', 'STYLE'],
  ] as const;
  for (const [key, dimension] of dimensions) {
    if (!applicable.includes(key)) continue;
    const entry = newDimensionItem(dimension, used, rubric.base.styleChecks ?? []);
    push(
      dimension === 'CORRECTNESS'
        ? { ...entry, minimum: rubric.base.correctnessThreshold ?? null }
        : entry,
      effectiveWeights.dimensions[key] ?? 0,
    );
  }
  for (const criterion of effectiveWeights.items) {
    const known = catalog.find(candidate => candidate.id === criterion.criterionId);
    const documentItem = rubric.criteria?.items.find(
      item => item.criterionId === criterion.criterionId,
    );
    if (known && criterion.enabled) {
      push(newCatalogItem(known, used, documentItem?.params ?? {}), criterion.weightOfTotal);
    }
  }

  return {
    schemaVersion: 1,
    language,
    passingThreshold: PLAN_DEFAULT_THRESHOLD,
    items: adjustPlanWeights(items),
    instructionSections: sections,
  };
}
