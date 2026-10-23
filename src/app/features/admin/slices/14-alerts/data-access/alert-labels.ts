import { I18nPort } from '../../../../../core/i18n';

/** Name of an indicator in the user's language, from the Backoffice indicator names. */
export function indicatorName(i18n: I18nPort, indicator: string): string {
  const key = `admin.backoffice.home.indicators.${indicator}`;
  const text = i18n.t(key);
  return text === key ? indicator : text;
}

/** A unit as the user reads it: `%` stays, the days are said in their language. */
export function unitText(i18n: I18nPort, unit: string): string {
  return unit === 'días' ? i18n.t('admin.alerts.units.days') : unit;
}
