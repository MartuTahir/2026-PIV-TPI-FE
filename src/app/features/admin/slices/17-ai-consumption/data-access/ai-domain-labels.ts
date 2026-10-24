import { AiDomain } from './ai-consumption.models';

/** Translation keys of the domains: the dictionaries use camelCase keys, the service snake_case values. */
const DOMAIN_KEYS: Readonly<Record<AiDomain, string>> = {
  tutor: 'tutor',
  agent: 'agent',
  personalized_challenge: 'personalizedChallenge',
  evaluator: 'evaluator',
  rag: 'rag',
  moderation: 'moderation',
  generator: 'generator',
  open_answer_grader: 'openAnswerGrader',
  platform: 'platform',
  unattributed: 'unattributed',
};

/**
 * Translation key of the name of a domain.
 *
 * @param domain domain as the service sends it; one the closed list does not know reads as unattributed.
 * @returns the key under `admin.aiConsumption.domains`.
 */
export function domainLabelKey(domain: AiDomain): string {
  return `admin.aiConsumption.domains.${DOMAIN_KEYS[domain] ?? DOMAIN_KEYS.unattributed}`;
}
