import {
  BackendInventoryItem,
  BackendItemStatus,
} from '../../accounting/data-access/accounting-http/backend-accounting.dto';

const ITEM_TYPE_LABELS: Record<string, string> = {
  SHIELD: 'Escudo',
  BOOST_XP: 'Potenciador de XP',
  BOOST_COINS: 'Potenciador de monedas',
  LIFE: 'Vida extra',
  LOOT_CHEST: 'Cofre',
};

const STATUS_VIEWS: Record<BackendItemStatus, InventoryStatusView> = {
  AVAILABLE: { label: 'Disponible', tone: 'green' },
  EQUIPPED: { label: 'Equipado', tone: 'cyan' },
  RESERVED: { label: 'Reservado', tone: 'gold' },
  CONSUMED: { label: 'Consumido', tone: 'neutral' },
};

/** How an item status is shown: its label and badge tone. */
export interface InventoryStatusView {
  readonly label: string;
  readonly tone: 'green' | 'cyan' | 'gold' | 'neutral';
}

/** One owned item of the course inventory, ready to render. */
export interface CourseInventoryItemView {
  readonly id: string;
  readonly name: string;
  readonly typeLabel: string;
  readonly status: InventoryStatusView;
  /** `DD/MM/YYYY` of the purchase, or `''` when unknown. */
  readonly acquiredOn: string;
}

/** Status order of the list: usable items first, consumed ones last. */
const STATUS_ORDER: Record<BackendItemStatus, number> = {
  AVAILABLE: 0,
  EQUIPPED: 1,
  RESERVED: 2,
  CONSUMED: 3,
};

/**
 * Maps the Accounting inventory of a course to the rows of the market
 * inventory: usable items first, then newest first within each status.
 * Item types are an open catalog, so an unknown type shows its raw code.
 */
export function toCourseInventoryView(
  items: readonly BackendInventoryItem[],
): CourseInventoryItemView[] {
  return [...items]
    .sort(
      (a, b) =>
        (STATUS_ORDER[a.status] ?? 9) - (STATUS_ORDER[b.status] ?? 9) ||
        (Date.parse(b.createdDatetime ?? '') || 0) - (Date.parse(a.createdDatetime ?? '') || 0),
    )
    .map(item => ({
      id: item.itemInstanceId,
      name: item.itemName,
      typeLabel: ITEM_TYPE_LABELS[item.itemType] ?? item.itemType,
      status: STATUS_VIEWS[item.status] ?? { label: item.status ?? '', tone: 'neutral' },
      acquiredOn: formatDay(item.createdDatetime),
    }));
}

/**
 * `2026-09-30T10:00:00Z` → `30/09/2026`, extracted from the ISO date prefix.
 * Kept deterministic across testing environments without browser timezone dependencies.
 */
function formatDay(dateTime: string | null | undefined): string {
  if (!dateTime) {
    return '';
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateTime);
  if (!match) {
    return '';
  }
  const [, year, month, day] = match;
  return `${day}/${month}/${year}`;
}
