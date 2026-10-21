import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';

import {
  GenericButton,
  GenericInput,
  GenericSelect,
  GenericSelectOption,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';

import {
  CLASSROOM_MAX_LENGTH,
  COHORT_MODALITY_OPTIONS,
  COHORT_VISIBILITY_OPTIONS,
  CohortSettings,
  CourseGeneralLink,
  DEFAULT_INVITATION_LINK_TTL_HOURS,
  DEFAULT_REGISTRATION_ALERT_DAYS,
  DISPLAY_NAME_MAX_LENGTH,
  LONG_DESCRIPTION_MAX_LENGTH,
  MAX_INVITATION_LINK_TTL_HOURS,
  MAX_REGISTRATION_ALERT_DAYS,
  MAX_STUDENTS_LIMIT,
  MIN_INVITATION_LINK_TTL_HOURS,
  MIN_REGISTRATION_ALERT_DAYS,
  SHORT_DESCRIPTION_MAX_LENGTH,
  UpdateCohortConfigurationRequest,
} from '../../data-access/cohort-settings.models';
import { CohortModality } from '../../data-access/course-cohort.models';
import { CohortColorPickerComponent } from '../cohort-color-picker/cohort-color-picker.component';
import { COURSES_HELP_TOPICS } from '../../help-topics';
import { CohortGeneralLinksComponent } from '../cohort-general-links/cohort-general-links.component';

/**
 * Presentational form to edit the configurable data of a Course Cohort. It only
 * emits the fields that changed, so untouched settings are never overwritten.
 */
@Component({
  selector: 'app-cohort-settings-form',
  standalone: true,
  imports: [
    GenericButton,
    GenericInput,
    GenericSelect,
    GenericTextarea,
    CohortColorPickerComponent,
    CohortGeneralLinksComponent,
    HelpHintComponent,
    TPipe,
  ],
  template: `
    <form class="settings-form" (submit)="submit($event)" novalidate>
      <fieldset class="group">
        <legend>{{ 'courses.settingsForm.identification' | t }}</legend>

        <div class="two-columns">
          <div>
            <generic-input
              [label]="'courses.settingsForm.displayName' | t"
              [placeholder]="courseBaseName() || ('courses.settingsForm.displayName' | t)"
              [error]="displayNameError()"
              [disabled]="locked()"
              [(value)]="displayName"
            />
            <p class="hint">
              {{
                'courses.settingsForm.displayNameHint'
                  | t: { suffix: courseBaseName() ? ' (' + courseBaseName() + ')' : '' }
              }}
            </p>
          </div>

          <generic-select
            [label]="'courses.settingsForm.visibility' | t"
            [options]="visibilityOptions()"
            [disabled]="locked()"
            [value]="selectsReady() ? visibility() : ''"
            (valueChange)="onVisibilityChange($event)"
          />
        </div>

        <div class="two-columns">
          <generic-textarea
            [label]="'courses.settingsForm.shortDescription' | t"
            [placeholder]="'courses.settingsForm.shortDescriptionPlaceholder' | t"
            [maxLength]="shortDescriptionMaxLength"
            [showCount]="true"
            [rows]="2"
            [disabled]="locked()"
            [(value)]="shortDescription"
          />

          <generic-textarea
            [label]="'courses.settingsForm.longDescription' | t"
            [placeholder]="'courses.settingsForm.longDescriptionPlaceholder' | t"
            [maxLength]="longDescriptionMaxLength"
            [showCount]="true"
            [rows]="3"
            [disabled]="locked()"
            [(value)]="longDescription"
          />
        </div>

        <app-cohort-color-picker [disabled]="locked()" [(color)]="color" />

        <generic-input
          [label]="'courses.settingsForm.tags' | t"
          [placeholder]="'courses.settingsForm.tagsPlaceholder' | t"
          [disabled]="locked()"
          [(value)]="tags"
        />
        <p class="hint">{{ 'courses.settingsForm.tagsHint' | t }}</p>
      </fieldset>

      <fieldset class="group">
        <legend>{{ 'courses.settingsForm.generalLinks' | t }}</legend>
        <p class="hint">{{ 'courses.settingsForm.generalLinksHint' | t }}</p>
        <app-cohort-general-links [disabled]="locked()" [(links)]="generalLinks" />
      </fieldset>

      <fieldset class="group">
        <legend>{{ 'courses.settingsForm.git' | t }}</legend>

        <generic-input
          [label]="'courses.settingsForm.gitOrg' | t"
          [placeholder]="'courses.settingsForm.gitOrgPlaceholder' | t"
          [disabled]="locked()"
          [(value)]="gitOrganization"
        />
        <p class="hint">{{ 'courses.settingsForm.gitHint' | t }}</p>
      </fieldset>

      <fieldset class="group">
        <legend>{{ 'courses.settingsForm.course' | t }}</legend>

        <div class="two-columns">
          <generic-select
            [label]="'courses.settingsForm.modality' | t"
            [options]="modalityOptions()"
            [disabled]="locked()"
            [value]="selectsReady() ? modality() : ''"
            (valueChange)="modality.set($event)"
          />
          <generic-input
            [label]="'courses.settingsForm.classroom' | t"
            [placeholder]="'courses.settingsForm.classroomPlaceholder' | t"
            [error]="classroomError()"
            [disabled]="locked()"
            [(value)]="classroom"
          />
        </div>

        <div class="four-columns">
          <generic-input
            [label]="'courses.settingsForm.startDate' | t"
            type="date"
            [disabled]="locked()"
            [(value)]="startDate"
          />
          <generic-input
            [label]="'courses.settingsForm.endDate' | t"
            type="date"
            [error]="datesError()"
            [disabled]="locked()"
            [(value)]="endDate"
          />
          <generic-input
            [label]="'courses.settingsForm.startTime' | t"
            type="time"
            [disabled]="locked()"
            [(value)]="startTime"
          />
          <generic-input
            [label]="'courses.settingsForm.endTime' | t"
            type="time"
            [error]="timesError()"
            [disabled]="locked()"
            [(value)]="endTime"
          />
        </div>
      </fieldset>

      <fieldset class="group" aria-labelledby="cohort-settings-enrollment-legend">
        <!-- The fieldset is named by the text only, so its name does not read the help button. -->
        <legend class="legend-row">
          <span id="cohort-settings-enrollment-legend">
            {{ 'courses.settingsForm.enrollment' | t }}
          </span>
          <app-help-hint [topic]="help.enrollment" />
        </legend>

        <div class="three-columns">
          <generic-input
            [label]="'courses.settingsForm.enrollmentStart' | t"
            type="date"
            [disabled]="locked()"
            [(value)]="enrollmentStartDate"
          />
          <generic-input
            [label]="'courses.settingsForm.enrollmentDeadline' | t"
            type="date"
            [error]="enrollmentDatesError()"
            [disabled]="locked()"
            [(value)]="enrollmentDeadline"
          />
          <generic-input
            [label]="'courses.settingsForm.maxStudents' | t"
            type="number"
            [placeholder]="'courses.settingsForm.maxStudentsPlaceholder' | t"
            [error]="maxStudentsError()"
            [disabled]="locked()"
            [(value)]="maxStudents"
          />
        </div>
        <p class="hint">
          {{ 'courses.settingsForm.enrollmentHint' | t: { max: maxStudentsLimit } }}
        </p>
      </fieldset>

      <fieldset class="group" aria-labelledby="cohort-settings-invitations-legend">
        <legend class="legend-row">
          <span id="cohort-settings-invitations-legend">
            {{ 'cohort.settings.invitations.legend' | t }}
          </span>
          <app-help-hint [topic]="help.invitations" />
        </legend>

        <div class="two-columns">
          <generic-input
            [label]="'cohort.settings.invitations.linkTtl' | t"
            type="number"
            [error]="invitationLinkTtlError()"
            [disabled]="locked()"
            [(value)]="invitationLinkTtlHours"
          />
          <generic-input
            [label]="'cohort.settings.invitations.alertDays' | t"
            type="number"
            [error]="registrationAlertDaysError()"
            [disabled]="locked()"
            [(value)]="registrationAlertDays"
          />
        </div>
        <p class="hint">
          {{
            'cohort.settings.invitations.hint'
              | t
                : {
                    linkTtl: invitationLinkTtlHours() || defaultInvitationLinkTtlHours,
                    minLinkTtl: minInvitationLinkTtlHours,
                    maxLinkTtl: maxInvitationLinkTtlHours,
                    defaultLinkTtl: defaultInvitationLinkTtlHours,
                    alertDays: registrationAlertDays() || defaultRegistrationAlertDays,
                    minAlertDays: minRegistrationAlertDays,
                    maxAlertDays: maxRegistrationAlertDays,
                    defaultAlertDays: defaultRegistrationAlertDays,
                  }
          }}
        </p>
      </fieldset>

      <div class="actions">
        <generic-button
          type="button"
          variant="ghost"
          [disabled]="locked() || !hasChanges()"
          (click)="discard()"
        >
          {{ 'courses.settingsForm.discard' | t }}
        </generic-button>
        <generic-button type="submit" variant="primary" [disabled]="locked()">
          {{ (submitting() ? 'courses.common.saving' : 'courses.settingsForm.saveChanges') | t }}
        </generic-button>
      </div>

      <p class="status" aria-live="polite">{{ submitHint() }}</p>
    </form>
  `,
  styles: `
    :host {
      display: block;
      width: 100%;
      max-width: 100%;
      min-width: 0;
      box-sizing: border-box;
    }

    .settings-form {
      display: grid;
      gap: 1.15rem;
      width: 100%;
      max-width: 100%;
      min-width: 0;
      box-sizing: border-box;
    }

    .group {
      display: grid;
      gap: 0.75rem;
      margin: 0;
      padding: 0;
      border: 0;
      min-width: 0;
      max-width: 100%;
    }

    legend {
      margin-bottom: 0.25rem;
      padding: 0 0 0.35rem;
      width: 100%;
      font-size: 0.9rem;
      font-weight: 700;
      color: var(--text-primary);
      border-bottom: 1px solid var(--border-subtle);
    }

    .legend-row {
      display: flex;
      align-items: center;
      gap: var(--space-1);
      min-width: 0;
    }

    .hint,
    .status {
      margin: -0.35rem 0 0;
      font-size: 0.8rem;
      color: var(--text-muted);
    }

    .status:empty {
      display: none;
    }

    .two-columns {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 0.85rem;
      align-items: start;
    }

    .three-columns {
      display: grid;
      grid-template-columns: 1fr 1fr 1fr;
      gap: 0.85rem;
      align-items: start;
    }

    .four-columns {
      display: grid;
      grid-template-columns: 1fr 1fr 1fr 1fr;
      gap: 0.85rem;
      align-items: start;
    }

    .actions {
      display: flex;
      justify-content: flex-end;
      gap: 0.75rem;
    }

    @media (max-width: 48rem) {
      .four-columns {
        grid-template-columns: 1fr 1fr;
      }

      .three-columns {
        grid-template-columns: 1fr;
      }
    }

    @media (max-width: 36rem) {
      .two-columns,
      .four-columns {
        grid-template-columns: 1fr;
      }

      .actions {
        flex-direction: column-reverse;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortSettingsFormComponent {
  private readonly i18n = inject(I18nPort);
  readonly settings = input.required<CohortSettings>();
  readonly initialStartDate = input.required<string>();
  readonly initialEndDate = input.required<string>();
  readonly courseBaseName = input('');
  readonly readOnly = input(false);
  readonly submitting = input(false);

  readonly saved = output<UpdateCohortConfigurationRequest>();

  readonly shortDescriptionMaxLength = SHORT_DESCRIPTION_MAX_LENGTH;
  readonly longDescriptionMaxLength = LONG_DESCRIPTION_MAX_LENGTH;
  readonly maxStudentsLimit = MAX_STUDENTS_LIMIT;
  readonly defaultInvitationLinkTtlHours = DEFAULT_INVITATION_LINK_TTL_HOURS;

  /** Help of the enrollment and invitation fields, beside their legends. */
  protected readonly help = COURSES_HELP_TOPICS;
  readonly minInvitationLinkTtlHours = MIN_INVITATION_LINK_TTL_HOURS;
  readonly maxInvitationLinkTtlHours = MAX_INVITATION_LINK_TTL_HOURS;
  readonly defaultRegistrationAlertDays = DEFAULT_REGISTRATION_ALERT_DAYS;
  readonly minRegistrationAlertDays = MIN_REGISTRATION_ALERT_DAYS;
  readonly maxRegistrationAlertDays = MAX_REGISTRATION_ALERT_DAYS;
  readonly modalityOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return COHORT_MODALITY_OPTIONS.map(option => ({ ...option, label: this.i18n.t(option.label) }));
  });
  readonly visibilityOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return COHORT_VISIBILITY_OPTIONS.map(option => ({
      ...option,
      label: this.i18n.t(option.label),
    }));
  });

  readonly displayName = linkedSignal(() => this.settings().displayName);
  readonly shortDescription = linkedSignal(() => this.settings().shortDescription);
  readonly longDescription = linkedSignal(() => this.settings().longDescription);
  readonly generalLinks = linkedSignal<CourseGeneralLink[]>(
    () => this.settings().generalLinks ?? [],
  );
  readonly color = linkedSignal(() => this.settings().color);
  readonly visibility = linkedSignal<'PUBLIC' | 'PRIVATE'>(
    () => this.settings().visibility || 'PRIVATE',
  );
  readonly tags = linkedSignal(() => this.settings().tags.join(', '));
  readonly gitOrganization = linkedSignal(() => this.settings().gitOrganization);
  readonly modality = linkedSignal<string>(() => this.settings().modality);
  readonly startDate = linkedSignal(() => this.initialStartDate());
  readonly endDate = linkedSignal(() => this.initialEndDate());
  readonly startTime = linkedSignal(() => this.settings().startTime);
  readonly endTime = linkedSignal(() => this.settings().endTime);
  readonly classroom = linkedSignal(() => this.settings().classroom);
  readonly enrollmentStartDate = linkedSignal(() => this.settings().enrollmentStartDate);
  readonly enrollmentDeadline = linkedSignal(() => this.settings().enrollmentDeadline);
  readonly maxStudents = linkedSignal(() => this.settings().maxStudents?.toString() ?? '');
  readonly invitationLinkTtlHours = linkedSignal(() =>
    String(this.settings().invitationLinkTtlHours ?? DEFAULT_INVITATION_LINK_TTL_HOURS),
  );
  readonly registrationAlertDays = linkedSignal(() =>
    String(this.settings().registrationAlertDays ?? DEFAULT_REGISTRATION_ALERT_DAYS),
  );

  readonly submitHint = signal('');

  /**
   * GenericSelect binds the native value before rendering its options, so the
   * first value would not be selected. The selects receive their value once
   * the options exist.
   */
  readonly selectsReady = signal(false);

  constructor() {
    afterNextRender(() => this.selectsReady.set(true));
  }

  readonly locked = computed(() => this.readOnly() || this.submitting());

  onVisibilityChange(value: string): void {
    if (value === 'PUBLIC' || value === 'PRIVATE') {
      this.visibility.set(value);
    }
  }

  readonly displayNameError = computed(() => {
    this.i18n.lang();
    return this.displayName().trim().length > DISPLAY_NAME_MAX_LENGTH
      ? this.i18n.t('courses.settingsForm.errors.maxLength', { max: DISPLAY_NAME_MAX_LENGTH })
      : '';
  });

  readonly datesError = computed(() => {
    this.i18n.lang();
    const start = this.startDate();
    const end = this.endDate();
    if (!start || !end) return this.i18n.t('courses.settingsForm.errors.datesRequired');
    return end < start ? this.i18n.t('courses.settingsForm.errors.endBeforeStart') : '';
  });

  readonly timesError = computed(() => {
    this.i18n.lang();
    const start = this.startTime();
    const end = this.endTime();
    return start && end && end <= start
      ? this.i18n.t('courses.settingsForm.errors.timesOrder')
      : '';
  });

  readonly classroomError = computed(() => {
    this.i18n.lang();
    return this.classroom().trim().length > CLASSROOM_MAX_LENGTH
      ? this.i18n.t('courses.settingsForm.errors.maxLength', { max: CLASSROOM_MAX_LENGTH })
      : '';
  });

  readonly enrollmentDatesError = computed(() => {
    this.i18n.lang();
    const start = this.enrollmentStartDate();
    const end = this.enrollmentDeadline();
    if (start && end && end < start) {
      return this.i18n.t('courses.cohortForm.errors.deadlineBeforeOpen');
    }
    if (end && this.endDate() && end > this.endDate()) {
      return this.i18n.t('courses.cohortForm.errors.deadlineAfterEnd');
    }
    return '';
  });

  /** Student limit typed by the user: null when empty, NaN when it is not a valid number. */
  private readonly parsedMaxStudents = computed<number | null>(() => {
    const value = this.maxStudents().trim();
    if (!value) return null;
    return /^\d+$/.test(value) ? Number(value) : Number.NaN;
  });

  readonly maxStudentsError = computed(() => {
    this.i18n.lang();
    const value = this.parsedMaxStudents();
    if (value === null) return '';
    return Number.isNaN(value) || value < 1 || value > MAX_STUDENTS_LIMIT
      ? this.i18n.t('courses.settingsForm.errors.maxStudentsRange', { max: MAX_STUDENTS_LIMIT })
      : '';
  });

  /** Typed TTL: null when empty, NaN when it is not a valid number. */
  private readonly parsedInvitationLinkTtl = computed<number | null>(() =>
    parseOptionalInteger(this.invitationLinkTtlHours()),
  );

  /** Typed alert delay: null when empty, NaN when it is not a valid number. */
  private readonly parsedRegistrationAlertDays = computed<number | null>(() =>
    parseOptionalInteger(this.registrationAlertDays()),
  );

  readonly invitationLinkTtlError = computed(() => {
    this.i18n.lang();
    const value = this.parsedInvitationLinkTtl();
    if (value === null) return '';
    return Number.isNaN(value) ||
      value < MIN_INVITATION_LINK_TTL_HOURS ||
      value > MAX_INVITATION_LINK_TTL_HOURS
      ? this.i18n.t('cohort.settings.invitations.linkTtlError', {
          min: MIN_INVITATION_LINK_TTL_HOURS,
          max: MAX_INVITATION_LINK_TTL_HOURS,
        })
      : '';
  });

  readonly registrationAlertDaysError = computed(() => {
    this.i18n.lang();
    const value = this.parsedRegistrationAlertDays();
    if (value === null) return '';
    return Number.isNaN(value) ||
      value < MIN_REGISTRATION_ALERT_DAYS ||
      value > MAX_REGISTRATION_ALERT_DAYS
      ? this.i18n.t('cohort.settings.invitations.alertDaysError', {
          min: MIN_REGISTRATION_ALERT_DAYS,
          max: MAX_REGISTRATION_ALERT_DAYS,
        })
      : '';
  });

  private readonly parsedTags = computed<string[]>(() =>
    this.tags()
      .split(',')
      .map(t => t.trim())
      .filter(Boolean),
  );

  /** Settings as currently typed in the form. */
  private readonly currentSettings = computed<CohortSettings>(() => {
    const saved = this.settings();
    const shortDesc = this.shortDescription().trim();
    const longDesc = this.longDescription().trim();

    return {
      displayName: this.displayName().trim(),
      // Legacy key kept as a copy of the short description for older readers.
      description: shortDesc !== saved.shortDescription ? shortDesc : saved.description,
      shortDescription: shortDesc,
      longDescription: longDesc,
      generalLinks: this.generalLinks(),
      color: this.color(),
      modality: this.modality() as CohortModality | '',
      startTime: this.startTime(),
      endTime: this.endTime(),
      classroom: this.classroom().trim(),
      enrollmentStartDate: this.enrollmentStartDate(),
      enrollmentDeadline: this.enrollmentDeadline(),
      maxStudents: this.parsedMaxStudents(),
      tags: this.parsedTags(),
      visibility: this.visibility(),
      invitationLinkTtlHours: this.parsedInvitationLinkTtl(),
      registrationAlertDays: this.parsedRegistrationAlertDays(),
      gitOrganization: this.gitOrganization().trim(),
    };
  });

  /** Fields that differ from the saved configuration, ready to send to the backend. */
  readonly changes = computed<UpdateCohortConfigurationRequest>(() => {
    const saved = this.settings();
    const current = this.currentSettings();
    const settings: Record<string, unknown> = {};
    for (const key of Object.keys(current) as (keyof CohortSettings)[]) {
      const value = current[key];
      if (key === 'tags') {
        const currentTags = current.tags;
        const savedTags = saved.tags || [];
        if (JSON.stringify(currentTags) !== JSON.stringify(savedTags)) {
          settings['tags'] = currentTags.length === 0 ? null : currentTags;
        }
      } else if (key === 'generalLinks') {
        const currentLinks = current.generalLinks || [];
        const savedLinks = saved.generalLinks || [];
        if (JSON.stringify(currentLinks) !== JSON.stringify(savedLinks)) {
          settings['generalLinks'] = currentLinks;
        }
      } else if (key === 'invitationLinkTtlHours' || key === 'registrationAlertDays') {
        // The form shows the product default when the cohort stores none, so
        // an untouched field is compared against that default: saving other
        // settings must not pin a value the professor never chose.
        const fallback =
          key === 'invitationLinkTtlHours'
            ? DEFAULT_INVITATION_LINK_TTL_HOURS
            : DEFAULT_REGISTRATION_ALERT_DAYS;
        if (value !== (saved[key] ?? fallback)) {
          settings[key] = value;
        }
      } else {
        // An emptied value is sent as null so the backend removes the key.
        if (value !== saved[key]) settings[key] = value === '' ? null : value;
      }
    }
    const changes: UpdateCohortConfigurationRequest = {};
    if (this.startDate() !== this.initialStartDate()) changes.startDate = this.startDate();
    if (this.endDate() !== this.initialEndDate()) changes.endDate = this.endDate();
    if (this.gitOrganization().trim() !== (saved.gitOrganization || '')) {
      changes.organization = this.gitOrganization().trim() || undefined;
      changes.gitOrganization = this.gitOrganization().trim() || undefined;
    }
    if (Object.keys(settings).length > 0) changes.settings = settings;
    return changes;
  });

  readonly hasChanges = computed(() => Object.keys(this.changes()).length > 0);

  submit(event: SubmitEvent): void {
    event.preventDefault();
    if (this.locked()) return;
    if (
      this.displayNameError() ||
      this.datesError() ||
      this.timesError() ||
      this.classroomError() ||
      this.enrollmentDatesError() ||
      this.maxStudentsError() ||
      this.invitationLinkTtlError() ||
      this.registrationAlertDaysError()
    ) {
      this.submitHint.set(this.i18n.t('courses.settingsForm.reviewFields'));
      return;
    }
    if (!this.hasChanges()) {
      this.submitHint.set(this.i18n.t('courses.settingsForm.noChanges'));
      return;
    }
    this.submitHint.set('');
    this.saved.emit(this.changes());
  }

  discard(): void {
    const saved = this.settings();
    this.displayName.set(saved.displayName);
    this.shortDescription.set(saved.shortDescription);
    this.longDescription.set(saved.longDescription);
    this.generalLinks.set(saved.generalLinks ?? []);
    this.color.set(saved.color);
    this.visibility.set(saved.visibility);
    this.tags.set((saved.tags || []).join(', '));
    this.gitOrganization.set(saved.gitOrganization);
    this.modality.set(saved.modality);
    this.startDate.set(this.initialStartDate());
    this.endDate.set(this.initialEndDate());
    this.startTime.set(saved.startTime);
    this.endTime.set(saved.endTime);
    this.classroom.set(saved.classroom);
    this.enrollmentStartDate.set(saved.enrollmentStartDate);
    this.enrollmentDeadline.set(saved.enrollmentDeadline);
    this.maxStudents.set(saved.maxStudents?.toString() ?? '');
    this.invitationLinkTtlHours.set(
      String(saved.invitationLinkTtlHours ?? DEFAULT_INVITATION_LINK_TTL_HOURS),
    );
    this.registrationAlertDays.set(
      String(saved.registrationAlertDays ?? DEFAULT_REGISTRATION_ALERT_DAYS),
    );
    this.submitHint.set('');
  }
}

/** Parses an optional integer typed in a text field: null when blank, NaN when malformed. */
function parseOptionalInteger(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  return /^\d+$/.test(trimmed) ? Number(trimmed) : Number.NaN;
}
