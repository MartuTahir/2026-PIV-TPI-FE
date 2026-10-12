import { AI_CALL_DOMAINS, AiCallDomain } from './ai-consumption-timeseries.models';

// TODO(ai-consumption-base): the domain labels are shared with the domains screen; move them to
// the slice base (prompt 0) when it lands.

/**
 * Translation key of a domain label. Dictionary keys are camelCase, wire values snake_case:
 * `open_answer_grader` → `adminAiConsumption.domains.openAnswerGrader`.
 */
export function domainLabelKey(domain: AiCallDomain): string {
  const camel = domain.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase());
  return `adminAiConsumption.domains.${camel}`;
}

/** Whether a text is one of the domains of the closed list. */
export function isAiCallDomain(value: string): value is AiCallDomain {
  return (AI_CALL_DOMAINS as readonly string[]).includes(value);
}
