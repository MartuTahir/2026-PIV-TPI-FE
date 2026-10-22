import type { HelpSources } from '../../../../core/ui/help-hint/help-hint.models';
import type { AI_CONSUMPTION_HELP_TOPICS } from './help-topics';

/** Contract of the consumption answers: every one carries the `estimated` mark. */
const MODELS =
  '2026-PIV-TPI-FE:src/app/features/admin/slices/17-ai-consumption/data-access/ai-consumption.models.ts (L110, L139-141)';

/** Notice the screens showed before the help: costs come from tokens and a price table. */
const ESTIMATED_NOTE =
  '2026-PIV-TPI-FE:src/app/features/admin/slices/17-ai-consumption/ui/estimated-amounts-note/estimated-amounts-note.component.ts (L7-10)';

/** The definition was written and approved by the owner of the screen. */
const OWNER = 'defined by Luciano Paz (Group 06, Backoffice), 2026-10-20';

/** The definitions of the month summary were written and approved by the owner of that screen. */
const SUMMARY_OWNER = 'defined by Joaquín Cortez (Group 06, Backoffice), 2026-10-22';

/** Contract of the llm-service (Tema 07) for the consumption endpoints, at the commit it was read. */
const CONTRACT = 'tpi-llm@edb705d9b:docs/contracts/llm-service.openapi.yaml';

/** Slice of the screens, at the commit the definitions were checked against. */
const SLICE = '2026-PIV-TPI-FE@6396c24bc:src/app/features/admin/slices/17-ai-consumption';

/** Page of the month summary: the month selector and the filters it sends. */
const SUMMARY_PAGE = `${SLICE}/pages/ai-consumption-summary/ai-consumption-summary.component.ts`;

/** Helpers of the month: which months are offered and how the service is asked for one. */
const SUMMARY_MONTH = `${SLICE}/data-access/summary-month.ts`;

/** Block with the figures of the month: cost, calls, tokens, ceiling and projection. */
const MONTH_METRICS = `${SLICE}/ui/month-metrics/month-metrics.component.ts`;

/** Thresholds of the ceiling semaphore, decided by the Backoffice. */
const CEILING_LEVEL = `${SLICE}/data-access/ceiling-level.ts`;

/** Block with the funded, consumed and remaining amounts of the providers. */
const FUNDS_BALANCE = `${SLICE}/ui/funds-balance/funds-balance.component.ts`;

/** Code of the llm-service (Tema 07), at the commit it was read. */
const LLM = 'tpi-llm@edb705d9b:app/src/main';

/** Month summary: the ceiling is only read here, to measure the cost of the month against it. */
const CEILING_SERVICE = `${LLM}/java/ar/edu/utn/frc/tup/piv/llm/application/service/AiConsumptionService.java`;

/** Balance of the providers: funded is the last declared total, zero while none was declared. */
const FUNDS_SERVICE = `${LLM}/java/ar/edu/utn/frc/tup/piv/llm/application/service/AiProviderFundsService.java`;

/** Consumed by provider: the whole history, with no dates, leaving out the courses without AI. */
const CONSUMPTION_QUERIES = `${LLM}/java/ar/edu/utn/frc/tup/piv/llm/adapter/out/persistence/AiConsumptionRepository.java`;

/** Configuration of the ceiling: the amount the summary measures the spending against. */
const LLM_CONFIG = `${LLM}/resources/application.yml`;

/**
 * Evidence behind the text of each help. Only the spec and the documentation read this file, so
 * nothing here travels in the bundle. The type asks for one entry per topic of
 * `AI_CONSUMPTION_HELP_TOPICS` and each entry for at least one source: a help without evidence
 * does not compile.
 */
export const AI_CONSUMPTION_HELP_SOURCES: Readonly<
  Record<keyof typeof AI_CONSUMPTION_HELP_TOPICS, HelpSources>
> = {
  estimatedAmounts: [MODELS, ESTIMATED_NOTE, OWNER],
  monthSummary: [
    `${CONTRACT} (L47-48, L1680-1682)`,
    `${SUMMARY_PAGE} (L27-30)`,
    `${SUMMARY_MONTH} (L4-6, L12-13, L53-57)`,
    SUMMARY_OWNER,
  ],
  // The meaning of the tokens is not in any document: it is the person's definition.
  monthMetrics: [`${CONTRACT} (L1681-1683)`, `${MONTH_METRICS} (L13-16, L48)`, SUMMARY_OWNER],
  ceilingUsage: [
    `${CONTRACT} (L1683, L3054)`,
    `${CEILING_LEVEL} (L7-26, L43-60)`,
    `${CEILING_SERVICE} (L39-48, L57-70)`,
    `${LLM_CONFIG} (L62-63)`,
    SUMMARY_OWNER,
  ],
  providersBalance: [
    `${CONTRACT} (L1683-1684, L1698-1699)`,
    `${FUNDS_BALANCE} (L12-19, L64)`,
    `${FUNDS_SERVICE} (L85-95, L126-129)`,
    `${CONSUMPTION_QUERIES} (L160-166)`,
    SUMMARY_OWNER,
  ],
};
