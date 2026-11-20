import type { GenericIconName } from '@2026-p4-fe/ui';

import type { CreditDirection, CreditMovementSource } from './ai-credit.models';

/** Who reads the movement: the student ("Te asignó el docente") or a teacher about a student. */
export type CreditMovementAudience = 'student' | 'teacher';

/** The fields of a movement, student or teacher projection, that decide how it is named. */
export interface CreditMovementLike {
  readonly direction: CreditDirection;
  readonly kind?: string;
  readonly domain: string | null;
  readonly source?: CreditMovementSource | null;
}

/** Translation key and icon of a movement, so it is recognized before it is read. */
export interface CreditMovementLabel {
  readonly key: string;
  readonly icon: GenericIconName;
}

const PREFIX = 'aiCredits.movements';

const SOURCE_ICONS: Readonly<Record<CreditMovementSource, GenericIconName>> = {
  INITIAL: 'star',
  PROFESSOR: 'book',
  ADMIN: 'plus',
  MARKET: 'store',
};

/** AI features the cosmetic balance charges, with their own names; any other is "Uso de IA". */
const USAGE_ICONS: Readonly<Record<string, GenericIconName>> = {
  tutor: 'bot',
  assistant: 'terminal',
  agent: 'book',
};

/**
 * Plain name of a credit movement for the demo screens, without technical states:
 *
 * - an entry by its `source`: "Asignación inicial", "Te asignó el docente" (or "Asignación del
 *   docente" for a teacher), "Recarga" and "Compra en Mercado";
 * - a use by its AI `domain`: "Tutor", "Agente de código", "Mi cuaderno", or "Uso de IA";
 * - an older llm-service without `source`: "Créditos recibidos" or "Uso de IA" by direction.
 *
 * @param movement the movement as the service sent it.
 * @param audience who reads it.
 * @returns its translation key and icon.
 */
export function creditMovementLabel(
  movement: CreditMovementLike,
  audience: CreditMovementAudience,
): CreditMovementLabel {
  const source = movement.source;
  if (source && Object.hasOwn(SOURCE_ICONS, source)) {
    const group = source === 'PROFESSOR' && audience === 'teacher' ? 'teacherSource' : 'source';
    return { key: `${PREFIX}.${group}.${source}`, icon: SOURCE_ICONS[source] };
  }
  if (movement.direction === 'DEBIT') {
    const domain =
      movement.domain === 'agent' && movement.kind !== 'NOTEBOOK_CONSUMPTION'
        ? null
        : movement.domain;
    return creditUsageLabel(domain);
  }
  if (movement.direction === 'CREDIT') return { key: `${PREFIX}.received`, icon: 'plus' };
  return { key: `${PREFIX}.other`, icon: 'scroll' };
}

/**
 * Name of an AI feature that used credits, as the movements and the student's chart say it.
 *
 * @param domain the AI domain the service recorded (`tutor`, `assistant`...), if any.
 * @returns its translation key and icon; an unknown or missing domain is "Uso de IA".
 */
export function creditUsageLabel(domain: string | null | undefined): CreditMovementLabel {
  return domain && Object.hasOwn(USAGE_ICONS, domain)
    ? { key: `${PREFIX}.usage.${domain}`, icon: USAGE_ICONS[domain] }
    : { key: `${PREFIX}.usage.other`, icon: 'bot' };
}
