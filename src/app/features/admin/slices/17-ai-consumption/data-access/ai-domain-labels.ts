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
  authoring: 'authoring',
  open_answer_grader: 'openAnswerGrader',
  practical_grader: 'practicalGrader',
  platform: 'platform',
  unattributed: 'unattributed',
};

/** Translation key of the name of a domain the closed list knows. */
export function domainLabelKey(domain: AiDomain): string {
  return `admin.aiConsumption.domains.${DOMAIN_KEYS[domain]}`;
}

/**
 * Name of a domain as the screens show it.
 *
 * @param domain domain as the service sends it.
 * @param i18n translator of the screen.
 * @returns its translated name; none reported reads as unattributed, and a domain the closed list
 *   does not know is shown as its code, so a new one stays traceable instead of reading as another.
 */
export function domainLabel(domain: string, i18n: { t(key: string): string }): string {
  if (!domain) {
    return i18n.t(domainLabelKey('unattributed'));
  }
  return Object.hasOwn(DOMAIN_KEYS, domain) ? i18n.t(domainLabelKey(domain as AiDomain)) : domain;
}
