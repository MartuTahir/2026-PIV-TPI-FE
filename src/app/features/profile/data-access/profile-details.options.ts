import { GenericSelectOption } from '@2026-p4-fe/ui';

import { I18nPort } from '../../../core/i18n';

/** ISO-3166-1 alpha-2 codes; users-service validates against the same standard. */
const COUNTRY_CODES = [
  'AD',
  'AE',
  'AF',
  'AG',
  'AI',
  'AL',
  'AM',
  'AO',
  'AQ',
  'AR',
  'AS',
  'AT',
  'AU',
  'AW',
  'AX',
  'AZ',
  'BA',
  'BB',
  'BD',
  'BE',
  'BF',
  'BG',
  'BH',
  'BI',
  'BJ',
  'BL',
  'BM',
  'BN',
  'BO',
  'BQ',
  'BR',
  'BS',
  'BT',
  'BV',
  'BW',
  'BY',
  'BZ',
  'CA',
  'CC',
  'CD',
  'CF',
  'CG',
  'CH',
  'CI',
  'CK',
  'CL',
  'CM',
  'CN',
  'CO',
  'CR',
  'CU',
  'CV',
  'CW',
  'CX',
  'CY',
  'CZ',
  'DE',
  'DJ',
  'DK',
  'DM',
  'DO',
  'DZ',
  'EC',
  'EE',
  'EG',
  'EH',
  'ER',
  'ES',
  'ET',
  'FI',
  'FJ',
  'FK',
  'FM',
  'FO',
  'FR',
  'GA',
  'GB',
  'GD',
  'GE',
  'GF',
  'GG',
  'GH',
  'GI',
  'GL',
  'GM',
  'GN',
  'GP',
  'GQ',
  'GR',
  'GS',
  'GT',
  'GU',
  'GW',
  'GY',
  'HK',
  'HM',
  'HN',
  'HR',
  'HT',
  'HU',
  'ID',
  'IE',
  'IL',
  'IM',
  'IN',
  'IO',
  'IQ',
  'IR',
  'IS',
  'IT',
  'JE',
  'JM',
  'JO',
  'JP',
  'KE',
  'KG',
  'KH',
  'KI',
  'KM',
  'KN',
  'KP',
  'KR',
  'KW',
  'KY',
  'KZ',
  'LA',
  'LB',
  'LC',
  'LI',
  'LK',
  'LR',
  'LS',
  'LT',
  'LU',
  'LV',
  'LY',
  'MA',
  'MC',
  'MD',
  'ME',
  'MF',
  'MG',
  'MH',
  'MK',
  'ML',
  'MM',
  'MN',
  'MO',
  'MP',
  'MQ',
  'MR',
  'MS',
  'MT',
  'MU',
  'MV',
  'MW',
  'MX',
  'MY',
  'MZ',
  'NA',
  'NC',
  'NE',
  'NF',
  'NG',
  'NI',
  'NL',
  'NO',
  'NP',
  'NR',
  'NU',
  'NZ',
  'OM',
  'PA',
  'PE',
  'PF',
  'PG',
  'PH',
  'PK',
  'PL',
  'PM',
  'PN',
  'PR',
  'PS',
  'PT',
  'PW',
  'PY',
  'QA',
  'RE',
  'RO',
  'RS',
  'RU',
  'RW',
  'SA',
  'SB',
  'SC',
  'SD',
  'SE',
  'SG',
  'SH',
  'SI',
  'SJ',
  'SK',
  'SL',
  'SM',
  'SN',
  'SO',
  'SR',
  'SS',
  'ST',
  'SV',
  'SX',
  'SY',
  'SZ',
  'TC',
  'TD',
  'TF',
  'TG',
  'TH',
  'TJ',
  'TK',
  'TL',
  'TM',
  'TN',
  'TO',
  'TR',
  'TT',
  'TV',
  'TW',
  'TZ',
  'UA',
  'UG',
  'UM',
  'US',
  'UY',
  'UZ',
  'VA',
  'VC',
  'VE',
  'VG',
  'VI',
  'VN',
  'VU',
  'WF',
  'WS',
  'YE',
  'YT',
  'ZA',
  'ZM',
  'ZW',
];

/** Spanish country name for an ISO code, falling back to the code itself. */
function countryLabel(code: string): string {
  try {
    return new Intl.DisplayNames(['es-AR'], { type: 'region' }).of(code) ?? code;
  } catch {
    return code;
  }
}

/** Country options sorted by Spanish name. */
export function countryOptions(): GenericSelectOption[] {
  return COUNTRY_CODES.map(code => ({ value: code, label: countryLabel(code) })).sort((a, b) =>
    a.label.localeCompare(b.label, 'es'),
  );
}

/**
 * Time zones the profile offers: the ones the platform's cohorts live in, from west to east.
 * users-service accepts any IANA id, so a zone saved before this list existed still shows.
 */
export const PROFILE_TIME_ZONES: readonly string[] = [
  'America/Argentina/Cordoba',
  'America/Montevideo',
  'America/Sao_Paulo',
  'America/Santiago',
  'America/Asuncion',
  'America/La_Paz',
  'America/Lima',
  'America/Bogota',
  'America/Mexico_City',
  'Europe/Madrid',
];

/** Translation key suffix of each offered zone, under `profile.details.timeZones`. */
const TIME_ZONE_NAME_KEYS: Readonly<Record<string, string>> = {
  'America/Argentina/Cordoba': 'argentina',
  'America/Montevideo': 'uruguay',
  'America/Sao_Paulo': 'brazil',
  'America/Santiago': 'chile',
  'America/Asuncion': 'paraguay',
  'America/La_Paz': 'bolivia',
  'America/Lima': 'peru',
  'America/Bogota': 'colombia',
  'America/Mexico_City': 'mexico',
  'Europe/Madrid': 'spain',
};

/**
 * Offset of a zone at an instant as `GMT-03:00`, the one in force then (a zone with daylight
 * saving time changes during the year). `null` when the browser does not know the zone.
 */
export function gmtOffset(zone: string, at: Date = new Date()): string | null {
  try {
    const name = new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'longOffset' })
      .formatToParts(at)
      .find(part => part.type === 'timeZoneName')?.value;
    if (!name) return null;
    return name === 'GMT' ? 'GMT+00:00' : name.replace('−', '-');
  } catch {
    return null;
  }
}

/**
 * How a zone reads: `GMT-03:00 · Argentina`. A zone that is not offered shows its own id instead
 * of a name, so a value saved earlier never turns blank.
 */
export function timeZoneLabel(zone: string, i18n: I18nPort, at: Date = new Date()): string {
  const key = TIME_ZONE_NAME_KEYS[zone];
  const nameKey = key ? `profile.details.timeZones.${key}` : null;
  const name = nameKey && i18n.has(nameKey) ? i18n.t(nameKey) : zone.replace(/_/g, ' ');
  const offset = gmtOffset(zone, at);
  return offset ? `${offset} · ${name}` : name;
}

/** The offered zones, plus the stored one when it is not among them. */
export function timeZoneOptions(current: string | null, i18n: I18nPort): GenericSelectOption[] {
  const zones =
    current && !PROFILE_TIME_ZONES.includes(current)
      ? [...PROFILE_TIME_ZONES, current]
      : PROFILE_TIME_ZONES;
  const now = new Date();
  return zones.map(zone => ({ value: zone, label: timeZoneLabel(zone, i18n, now) }));
}
