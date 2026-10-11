import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterRenderEffect,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';

import {
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericSwitch,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { HTML_LANG } from '../../../../core/i18n/i18n.models';
import {
  CITY_MAX_LENGTH,
  ProfileDetails,
  UpdateProfileDetailsRequest,
  buildProfileDetailsUpdate,
  containsHtml,
  normalizeText,
} from '../../data-access/profile-details.models';
import { countryOptions, timeZoneOptions } from '../../data-access/profile-details.options';

/** A cleared text field is stored blank, so empty counts as not set too. */
function textOrNull(value: string | null): string | null {
  return value !== null && value.trim() !== '' ? value : null;
}

/** One access timestamp: how long ago, plus the exact local date. */
interface AccessMoment {
  relative: string;
  exact: string;
}

const RELATIVE_UNITS: readonly [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 365 * 24 * 3600],
  ['month', 30 * 24 * 3600],
  ['week', 7 * 24 * 3600],
  ['day', 24 * 3600],
  ['hour', 3600],
  ['minute', 60],
];

/** "2 hours ago" in the given locale; under a minute reads as "now". */
function formatRelative(date: Date, locale: string, now: number): string {
  const seconds = Math.round((date.getTime() - now) / 1000);
  const formatter = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
  const match = RELATIVE_UNITS.find(([, size]) => Math.abs(seconds) >= size);
  return match
    ? formatter.format(Math.trunc(seconds / match[1]), match[0])
    : formatter.format(0, 'second');
}

/** Current time in an IANA zone, or `null` when the browser does not know the zone. */
function localTime(timeZone: string | null, locale: string, now: number): string | null {
  if (!timeZone) return null;
  try {
    return new Intl.DateTimeFormat(locale, {
      hour: '2-digit',
      minute: '2-digit',
      timeZone,
    }).format(new Date(now));
  } catch {
    return null;
  }
}

/** How often the clock below ticks: the relative dates and the local time it feeds never need finer. */
const CLOCK_INTERVAL_MS = 60_000;

/**
 * Presentational card for the caller's extended profile: a read view and an
 * edit form. The page owns the request and the `editing` flag; this component
 * only builds the partial update and emits it.
 */
@Component({
  selector: 'app-profile-details-card',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericSwitch,
    GenericTitle,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './profile-details-card.component.html',
  styleUrl: './profile-details-card.component.css',
})
export class ProfileDetailsCardComponent {
  private readonly fb = inject(FormBuilder);
  private readonly i18n = inject(I18nPort);
  private readonly destroyRef = inject(DestroyRef);

  readonly details = input.required<ProfileDetails>();
  readonly editing = input(false);
  readonly saving = input(false);
  readonly errorMessage = input<string | null>(null);

  readonly editRequested = output<void>();
  readonly historyRequested = output<void>();
  readonly cancelled = output<void>();
  readonly saved = output<UpdateProfileDetailsRequest>();

  private readonly countrySelect = viewChild<ElementRef<HTMLSelectElement>>('countrySelect');
  private readonly cityInput = viewChild<ElementRef<HTMLInputElement>>('cityInput');

  protected readonly countries = countryOptions();
  protected readonly timeZones = computed(() => timeZoneOptions(this.details().timeZone));

  protected readonly form = this.fb.nonNullable.group({
    country: '',
    city: '',
    timeZone: '',
    emailVisibleToCourse: false,
  });

  private readonly locale = computed(() => HTML_LANG[this.i18n.lang()]);

  /** Ticks every minute so "now" and "2 minutes ago" stay right while the card sits open. */
  private readonly clock = signal(Date.now());

  /** Read view rows; `value: null` renders as "not set". */
  protected readonly rows = computed(() => {
    const details = this.details();
    const country = this.countries.find(option => option.value === details.country);
    return [
      {
        key: 'country',
        label: 'profile.details.country',
        value: country?.label ?? details.country,
        extra: null,
        wide: false,
      },
      {
        key: 'city',
        label: 'profile.details.city',
        value: textOrNull(details.city),
        extra: null,
        wide: false,
      },
      {
        key: 'timeZone',
        label: 'profile.details.timeZone',
        value: details.timeZone?.replace(/_/g, ' ') ?? null,
        extra: localTime(details.timeZone, this.locale(), this.clock()),
        wide: true,
      },
      {
        key: 'emailVisibleToCourse',
        label: 'profile.details.emailVisible',
        value: this.i18n.t(
          details.emailVisibleToCourse ? 'profile.details.yes' : 'profile.details.no',
        ),
        extra: null,
        wide: false,
      },
    ];
  });

  /** Last and first access; `null` when the user has never signed in. */
  protected readonly activity = computed(() => {
    const { lastAccessAt, firstAccessAt } = this.details();
    const last = this.accessMoment(lastAccessAt);
    const first = this.accessMoment(firstAccessAt);
    return last || first ? { last, first } : null;
  });

  constructor() {
    // Each time the edit opens, start from the stored values.
    effect(() => {
      if (!this.editing()) return;
      const details = untracked(() => this.details());
      this.form.reset({
        country: details.country ?? '',
        city: details.city ?? '',
        timeZone: details.timeZone ?? '',
        emailVisibleToCourse: details.emailVisibleToCourse,
      });
    });

    // Disabling the fieldset while saving drops focus to <body>; after a failed save,
    // return it to the form (after render, once the fields are enabled again).
    afterRenderEffect(() => {
      if (this.editing() && !this.saving() && this.errorMessage()) {
        this.countrySelect()?.nativeElement.focus();
      }
    });

    const clockId = setInterval(() => this.clock.set(Date.now()), CLOCK_INTERVAL_MS);
    this.destroyRef.onDestroy(() => clearInterval(clockId));
  }

  protected cityError(): string {
    return this.textError(this.form.controls.city.value, CITY_MAX_LENGTH);
  }

  protected submit(): void {
    if (this.saving()) return;
    if (this.cityError()) {
      // Focus lands on the field, so the screen reader reads its linked error.
      this.cityInput()?.nativeElement.focus();
      return;
    }
    const body = buildProfileDetailsUpdate(this.details(), this.form.getRawValue());
    if (body === null) {
      this.cancelled.emit();
      return;
    }
    this.saved.emit(body);
  }

  /** Mirrors the backend rules so the user finds out before the round trip. */
  private textError(value: string, maxLength: number): string {
    if (normalizeText(value).length > maxLength) {
      return this.i18n.t('profile.details.errors.maxLength', { max: maxLength });
    }
    if (containsHtml(value)) return this.i18n.t('profile.details.errors.html');
    return '';
  }

  private accessMoment(value: string | null): AccessMoment | null {
    if (!value) return null;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return null;
    const locale = this.locale();
    return {
      relative: formatRelative(date, locale, this.clock()),
      exact: date.toLocaleDateString(locale, { dateStyle: 'medium' }),
    };
  }
}
