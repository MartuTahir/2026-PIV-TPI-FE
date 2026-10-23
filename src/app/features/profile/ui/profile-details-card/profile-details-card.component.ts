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
  viewChildren,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';

import {
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericSelect,
  GenericSwitch,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import {
  CITY_MAX_LENGTH,
  PROFILE_NETWORKS,
  ProfileDetails,
  ProfileNetwork,
  SOCIAL_LINK_MAX_LENGTH,
  UpdateProfileDetailsRequest,
  WORKPLACE_MAX_LENGTH,
  assignLinkSlots,
  buildProfileDetailsUpdate,
  containsHtml,
  normalizeText,
  socialLinkError,
} from '../../data-access/profile-details.models';
import { SocialNetwork, describeSocialLink } from '../../../../core/utils/social-link.util';
import {
  countryLabel,
  cityOptions,
  countryOptions,
  isListedCity,
  timeZoneLabel,
  timeZoneOptions,
} from '../../data-access/profile-details.options';
import { SocialNetworkIconComponent } from '../../../../shared/ui/social-network-icon/social-network-icon.component';

/** A cleared text field is stored blank, so empty counts as not set too. */
function textOrNull(value: string | null): string | null {
  return value !== null && value.trim() !== '' ? value : null;
}

/** Form fields drawn with the kit's select. */
type KitSelectField = 'country' | 'city' | 'timeZone';

interface SocialRow {
  network: SocialNetwork;
  visible: string;
  href: string | null;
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
    GenericSelect,
    GenericSwitch,
    TPipe,
    SocialNetworkIconComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './profile-details-card.component.html',
  styleUrl: './profile-details-card.component.css',
})
export class ProfileDetailsCardComponent {
  private readonly fb = inject(FormBuilder);
  private readonly i18n = inject(I18nPort);

  readonly details = input.required<ProfileDetails>();
  readonly editing = input(false);
  readonly saving = input(false);
  readonly errorMessage = input<string | null>(null);

  readonly editRequested = output<void>();
  readonly cancelled = output<void>();
  readonly saved = output<UpdateProfileDetailsRequest>();

  // The kit's select: focus goes to the control that opens its listbox.
  private readonly countrySelect = viewChild<string, ElementRef<HTMLElement>>('countrySelect', {
    read: ElementRef,
  });
  private readonly cityInput = viewChild<ElementRef<HTMLInputElement>>('cityInput');
  private readonly workplaceInput = viewChild<ElementRef<HTMLInputElement>>('workplaceInput');
  private readonly linkInputs = viewChildren<ElementRef<HTMLInputElement>>('linkInput');

  /**
   * The date every GMT offset on the card is read at, so the list and the read view agree. It is
   * taken again whenever the details change or the editor opens, so a tab left open across a
   * daylight saving change shows the right offset the next time the card is used.
   */
  private readonly offsetDate = computed(() => {
    this.details();
    this.editing();
    return new Date();
  });

  /** The select's list, named in the language of the page; only built while the editor is open. */
  protected readonly countries = computed(() => countryOptions(this.i18n.locale()));
  protected readonly timeZones = computed(() =>
    timeZoneOptions(this.details().timeZone, this.i18n, this.offsetDate()),
  );

  /** The city list while the country has one (Argentina); null means the city is typed by hand. */
  protected readonly cities = computed(() => {
    const value = this.formValue();
    return cityOptions(value.country ?? '', value.city ?? '');
  });

  protected readonly form = this.fb.nonNullable.group({
    country: '',
    city: '',
    timeZone: '',
    emailVisibleToCourse: false,
    workplace: '',
    linkedin: '',
    github: '',
    instagram: '',
    website: '',
  });

  private readonly formValue = toSignal(this.form.valueChanges, {
    initialValue: this.form.getRawValue(),
  });

  protected readonly linkSlots = PROFILE_NETWORKS.map(network => ({
    id: `profile-${network}`,
    control: network,
    labelKey: `profile.details.networks.${network}`,
    placeholderKey: `profile.details.placeholders.${network}`,
  }));

  /** Read view rows; `value: null` renders as "not set". */
  protected readonly rows = computed(() => {
    const details = this.details();
    return [
      {
        key: 'country',
        label: 'profile.details.country',
        // Named on its own: the read view does not need the whole list, only this country.
        value: details.country ? countryLabel(details.country, this.i18n.locale()) : null,
        wide: false,
      },
      {
        key: 'city',
        label: 'profile.details.city',
        value: textOrNull(details.city),
        wide: false,
      },
      {
        key: 'timeZone',
        label: 'profile.details.timeZone',
        value: details.timeZone
          ? timeZoneLabel(details.timeZone, this.i18n, this.offsetDate())
          : null,
        wide: false,
      },
      {
        key: 'workplace',
        label: 'profile.details.workplace',
        value: textOrNull(details.workplace),
        wide: false,
      },
      {
        key: 'emailVisibleToCourse',
        label: 'profile.details.emailVisible',
        value: this.i18n.t(
          details.emailVisibleToCourse ? 'profile.details.yes' : 'profile.details.no',
        ),
        wide: true,
      },
    ];
  });

  protected readonly socialRows = computed(() => networkRows(this.details().socialLinks));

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
        workplace: details.workplace ?? '',
        ...assignLinkSlots(details.socialLinks),
      });
    });

    // Disabling the fieldset while saving drops focus to <body>; after a failed save,
    // return it to the form (after render, once the fields are enabled again).
    afterRenderEffect(() => {
      if (this.editing() && !this.saving() && this.errorMessage()) {
        // The kit's trigger carries role="combobox" (pinned by a spec); a <button> is the fallback
        // so focus still returns to the form if the kit ever drops the role.
        this.countrySelect()
          ?.nativeElement.querySelector<HTMLElement>('[role="combobox"], button')
          ?.focus();
      }
    });
  }

  /**
   * What a kit select shows: the form's value, read through its signal so a reset reaches it.
   * The kit's select is not a form control, so each one is wired by hand to its form field
   * with this and {@link setSelect}.
   */
  protected selectValue(name: KitSelectField): string {
    return this.formValue()[name] ?? '';
  }

  /**
   * The kit's select only emits `valueChange`: copy it into the form field as the user's edit.
   * A value the field already holds is not an edit, so it leaves the field pristine.
   */
  protected setSelect(name: KitSelectField, value: string): void {
    const control = this.form.controls[name];
    if (control.value !== value) {
      control.setValue(value);
      control.markAsDirty();
      // A typed city is not one of the list: moving to a country with a list asks for a new pick.
      if (name === 'country' && !isListedCity(value, this.form.controls.city.value)) {
        if (cityOptions(value, '')) this.form.controls.city.setValue('');
      }
    }
    control.markAsTouched();
  }

  /**
   * Marks the field touched when focus leaves the select: not when it moves inside it (from the
   * trigger to its listbox), and not when the window itself loses focus (alt-tab), which also
   * fires `focusout` with no related target while the focus is still on the select. Choosing an
   * option marks it touched through {@link setSelect}.
   */
  protected touchSelectOnLeave(name: KitSelectField, event: FocusEvent): void {
    const select = event.currentTarget as HTMLElement;
    const windowLostFocus = !document.hasFocus();
    if (windowLostFocus || select.contains(event.relatedTarget as Node | null)) return;
    this.form.controls[name].markAsTouched();
  }

  protected cityError(): string {
    return this.textError(this.form.controls.city.value, CITY_MAX_LENGTH);
  }

  protected workplaceError(): string {
    return this.textError(this.form.controls.workplace.value, WORKPLACE_MAX_LENGTH);
  }

  /** The error of each link field, parsed once per change instead of once per binding. */
  protected readonly linkErrors = computed(() => {
    const value = this.formValue();
    const errors = {} as Record<ProfileNetwork, string>;
    for (const network of PROFILE_NETWORKS) {
      const key = socialLinkError(value[network] ?? '', network);
      errors[network] = key ? this.i18n.t(key, { max: SOCIAL_LINK_MAX_LENGTH }) : '';
    }
    return errors;
  });

  protected submit(): void {
    if (this.saving()) return;
    const linkProblem = this.linkSlots.find(slot => this.linkErrors()[slot.control]);
    if (this.cityError()) {
      this.cityInput()?.nativeElement.focus();
      return;
    }
    if (this.workplaceError()) {
      this.workplaceInput()?.nativeElement.focus();
      return;
    }
    if (linkProblem) {
      this.linkInputs()
        .find(input => input.nativeElement.id === linkProblem.id)
        ?.nativeElement.focus();
      return;
    }
    const raw = this.form.getRawValue();
    const body = buildProfileDetailsUpdate(this.details(), {
      country: raw.country,
      city: raw.city,
      timeZone: raw.timeZone,
      emailVisibleToCourse: raw.emailVisibleToCourse,
      workplace: raw.workplace,
      socialLinks: {
        github: raw.github,
        linkedin: raw.linkedin,
        instagram: raw.instagram,
        website: raw.website,
      },
    });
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
}

/** One row per network. A missing address has no href; the template shows "not set". */
function networkRows(links: readonly string[] | null | undefined): SocialRow[] {
  const slots = assignLinkSlots(links);
  return PROFILE_NETWORKS.map(network => {
    const stored = slots[network] ? describeSocialLink(slots[network]) : null;
    return stored
      ? { network, visible: stored.visible, href: stored.href }
      : { network, visible: '', href: null };
  });
}
