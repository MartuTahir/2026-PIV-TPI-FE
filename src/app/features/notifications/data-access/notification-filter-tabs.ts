/** The seven tabs of the bell and the history, in the order they are shown. */
export const NOTIFICATION_FILTER_TABS = [
  { id: 'GRADES', codes: ['GRADES', 'COURSES'] },
  { id: 'CHALLENGES', codes: ['CHALLENGES'] },
  { id: 'ALERTS', codes: ['ALERTS'] },
  { id: 'CHAT', codes: ['CHAT'] },
  { id: 'MARKET', codes: ['MARKET'] },
  { id: 'COMMUNITY', codes: ['COMMUNITY'] },
  { id: 'SYSTEM', codes: ['SYSTEM', 'ACCOUNT', 'OTHER'] },
] as const;

export type NotificationFilterTabId = (typeof NOTIFICATION_FILTER_TABS)[number]['id'];

const TAB_BY_CODE = new Map<string, NotificationFilterTabId>(
  NOTIFICATION_FILTER_TABS.flatMap(tab => tab.codes.map(code => [code, tab.id] as const)),
);

/** Codes the API stores in Spanish, beside the English ones the filters send. */
const CATEGORY_ALIAS: Readonly<Record<string, NotificationFilterTabId>> = {
  NOTAS: 'GRADES',
  DESAFIOS: 'CHALLENGES',
  MENSAJES: 'CHAT',
  MESSAGES: 'CHAT',
  SUBASTAS: 'MARKET',
  AUCTIONS: 'MARKET',
  COMUNIDAD: 'COMMUNITY',
  SISTEMA: 'SYSTEM',
};

/** Tab that owns a stored category code. Unknown codes stay under Sistema. */
export function tabForCategory(code: string | null | undefined): NotificationFilterTabId {
  const key = (code ?? '').toUpperCase().trim();
  return TAB_BY_CODE.get(key) ?? CATEGORY_ALIAS[key] ?? 'SYSTEM';
}

/** Like {@link tabForCategory} but returns `null` for unknown or absent codes instead of defaulting to `'SYSTEM'`. */
export function tabForCategoryOrNull(
  code: string | null | undefined,
): NotificationFilterTabId | null {
  const key = (code ?? '').toUpperCase().trim();
  return TAB_BY_CODE.get(key) ?? CATEGORY_ALIAS[key] ?? null;
}

/**
 * Same colours as the dots on "Preferencias por categoría", in that row order:
 * Calificaciones, Desafíos, Alertas, Mensajes, Mercado, Comunidad, Sistema. The six accent
 * colours of the kit are taken, so Comunidad uses the text colour, which follows the theme.
 */
const TAB_ACCENT: Readonly<Record<NotificationFilterTabId, string>> = {
  GRADES: 'var(--tpi-primary)',
  CHALLENGES: 'var(--accent-secondary)',
  ALERTS: 'var(--tpi-danger)',
  CHAT: 'var(--tpi-success)',
  MARKET: 'var(--tpi-warning)',
  COMMUNITY: 'var(--tpi-text)',
  SYSTEM: 'var(--tpi-text-secondary)',
};

/** Colour token of one filter tab. */
export function tabAccent(id: NotificationFilterTabId): string {
  return TAB_ACCENT[id];
}

/** Colour token of a stored category, through the tab that owns it. */
export function categoryAccent(code: string | null | undefined): string {
  return TAB_ACCENT[tabForCategory(code)];
}

/** Whether the applied category filter is exactly one tab. */
export function activeFilterTab(categories: readonly string[]): NotificationFilterTabId | null {
  const selected = new Set(categories);
  return (
    NOTIFICATION_FILTER_TABS.find(
      tab => tab.codes.length === selected.size && tab.codes.every(code => selected.has(code)),
    )?.id ?? null
  );
}
