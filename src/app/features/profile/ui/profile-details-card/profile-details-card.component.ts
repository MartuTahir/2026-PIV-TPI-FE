import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterRenderEffect,
  computed,
  effect,
  inject,
  input,
  output,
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

import {
  CITY_MAX_LENGTH,
  ProfileDetails,
  UpdateProfileDetailsRequest,
  buildProfileDetailsUpdate,
  containsHtml,
  normalizeText,
} from '../../data-access/profile-details.models';
import { countryOptions, timeZoneOptions } from '../../data-access/profile-details.options';

const NOT_SET = 'Sin especificar';

/** A cleared text field is stored blank, so empty counts as not set too. */
function textOrNotSet(value: string | null): string {
  return value !== null && value.trim() !== '' ? value : NOT_SET;
}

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
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './profile-details-card.component.html',
  styleUrl: './profile-details-card.component.css',
})
export class ProfileDetailsCardComponent {
  private readonly fb = inject(FormBuilder);

  readonly details = input.required<ProfileDetails>();
  readonly editing = input(false);
  readonly saving = input(false);
  readonly errorMessage = input<string | null>(null);

  readonly editRequested = output<void>();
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

  protected readonly rows = computed(() => {
    const details = this.details();
    const country = this.countries.find(option => option.value === details.country);
    return [
      { label: 'País', value: country?.label ?? details.country ?? NOT_SET },
      { label: 'Ciudad', value: textOrNotSet(details.city) },
      { label: 'Zona horaria', value: details.timeZone?.replace(/_/g, ' ') ?? NOT_SET },
      {
        label: 'Email visible para el curso',
        value: details.emailVisibleToCourse ? 'Sí' : 'No',
      },
    ];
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
    if (normalizeText(value).length > maxLength) return `Máximo ${maxLength} caracteres.`;
    if (containsHtml(value)) return 'No se permite código HTML.';
    return '';
  }
}
