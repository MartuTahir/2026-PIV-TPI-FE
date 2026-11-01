import { Injectable, computed, inject } from '@angular/core';

import { SystemSettingsService } from '../config/system-settings';
import {
  DateInput,
  FALLBACK_DATE_PATTERN,
  FALLBACK_TIME_PATTERN,
  NumberInput,
  NumberSeparators,
  datePartOf,
  formatAmount,
  formatInstant,
  numberSeparators,
  timePartOf,
} from './regional-format';

/**
 * Formats dates and numbers the way the active system settings say (HU19, S3-12):
 * the pattern of SYS-03, the zone of SYS-02 and the locale of SYS-04.
 *
 * Every method reads `SystemSettingsService.settings()`, a signal, so a template or a
 * `computed` that calls it updates by itself when an ADMIN changes a setting. Until the
 * settings arrive it formats with their defaults (`dd/MM/yyyy HH:mm`, Córdoba, es-AR).
 */
@Injectable({ providedIn: 'root' })
export class RegionalFormatService {
  private readonly systemSettings = inject(SystemSettingsService);

  /** Active number locale from system settings (SYS-04). */
  readonly numberLocale = computed(() => this.systemSettings.settings().numberLocale);

  /** Separators (thousand, decimal, csvDelimiter) for the active number locale. */
  readonly separators = computed(() => numberSeparators(this.numberLocale()));

  /** Date and time of an instant with the SYS-03 pattern, e.g. `20/10/2026 14:30`. */
  dateTime(value: DateInput): string {
    const { dateTimeFormat, numberLocale, timeZone } = this.systemSettings.settings();
    return formatInstant(value, dateTimeFormat, numberLocale, timeZone);
  }

  /** Day of an instant with the date part of SYS-03, e.g. `20/10/2026`. */
  date(value: DateInput): string {
    const { dateTimeFormat, numberLocale, timeZone } = this.systemSettings.settings();
    return formatInstant(
      value,
      datePartOf(dateTimeFormat),
      numberLocale,
      timeZone,
      FALLBACK_DATE_PATTERN,
    );
  }

  /** Time of an instant with the time part of SYS-03, in the SYS-02 zone, e.g. `14:30`. */
  time(value: DateInput): string {
    const { dateTimeFormat, numberLocale, timeZone } = this.systemSettings.settings();
    return formatInstant(
      value,
      timePartOf(dateTimeFormat),
      numberLocale,
      timeZone,
      FALLBACK_TIME_PATTERN,
    );
  }

  /**
   * A number with the SYS-04 separators, e.g. `1.234,5` in es-AR.
   *
   * @param value number to format
   * @param digitsInfo Angular digits info, e.g. `1.0-2`
   */
  number(value: NumberInput, digitsInfo?: string): string {
    return formatAmount(value, this.numberLocale(), digitsInfo);
  }

  /** Separators (thousand, decimal, csvDelimiter) for the active number locale. */
  numberSeparators(): NumberSeparators {
    return this.separators();
  }
}
