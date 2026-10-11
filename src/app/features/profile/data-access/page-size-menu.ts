import { GenericMenuItem } from '@2026-p4-fe/ui';

import { I18nPort } from '../../../core/i18n';

/** Page-size dropdown items for the given options; the size in use is marked with a check. */
export function pageSizeMenuItems(
  i18n: I18nPort,
  options: readonly number[],
  current: number,
  labelKey: string,
): GenericMenuItem[] {
  return options.map(size => {
    const label = i18n.t(labelKey, { size });
    return { id: String(size), label: size === current ? `✓ ${label}` : label };
  });
}

/** The size the user picked, if it's one of `options` and different from `current`; `null` otherwise. */
export function pickPageSize(
  options: readonly number[],
  current: number,
  requestedId: string,
): number | null {
  const size = Number(requestedId);
  return options.includes(size) && size !== current ? size : null;
}
