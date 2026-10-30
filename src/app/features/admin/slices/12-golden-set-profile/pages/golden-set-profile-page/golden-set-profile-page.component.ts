import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';

import {
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericCard,
  GenericDataItem,
  GenericDataList,
  GenericEmptyState,
  GenericPageLoading,
  GenericSelect,
  GenericSelectOption,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { PermissionsService } from '../../../../../../core/services/permissions.service';
import { HelpHintComponent } from '../../../../../../core/ui/help-hint/help-hint.component';
import {
  CalibrationNotice,
  describeCalibrationError,
  isMissingProfile,
} from '../../../../data-access/calibration-facade';
import { InstitutionalGoldenSetsService } from '../../../12-golden-set-cases/data-access/institutional-golden-sets.service';
import { RubricTemplatesService } from '../../../21-rubric-templates/data-access/rubric-templates.service';
import {
  ProfileEntry,
  profileLabelKeyOf,
  toProfileEntries,
} from '../../data-access/calibration-profile.models';
import { CalibrationProfileService } from '../../data-access/calibration-profile.service';
import { GOLDEN_SET_PROFILE_HELP_TOPICS } from '../../help-topics';

/** Profile fields that hold a version id the page can name. */
const GOLDEN_SET_FIELDS = new Set(['goldenSetVersionId', 'golden_set_version_id']);
const RUBRIC_FIELDS = new Set(['rubricVersionId', 'rubric_version_id']);

/**
 * @param saved the id the profile holds, empty when there is no profile
 * @param options the published versions the admin can pick
 * @returns the saved id when it can be picked, the first option otherwise
 */
function initialPick(saved: string, options: readonly GenericSelectOption[]): string {
  return options.some(option => option.value === saved) ? saved : (options[0]?.value ?? '');
}

/**
 * Institutional calibration profile page (S12, HU06): the ADMIN reads the golden set and the
 * rubric of the base calibration, the one every platform model passes before it can evaluate
 * (ADR-018), and picks them among the published rubric templates and the published institutional
 * golden sets (OpenAPI 4.19.0). llm-service owns the profile; the next calibration uses the saved
 * pair.
 */
@Component({
  selector: 'app-golden-set-profile-page',
  standalone: true,
  imports: [
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericCard,
    GenericDataList,
    GenericEmptyState,
    GenericPageLoading,
    GenericSelect,
    GenericTitle,
    HelpHintComponent,
    RouterLink,
    TPipe,
  ],
  templateUrl: './golden-set-profile-page.component.html',
  styleUrl: './golden-set-profile-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GoldenSetProfilePageComponent {
  private readonly service = inject(CalibrationProfileService);
  private readonly templatesService = inject(RubricTemplatesService);
  private readonly goldenSetsService = inject(InstitutionalGoldenSetsService);
  private readonly i18n = inject(I18nPort);
  private readonly permissions = inject(PermissionsService);
  private readonly destroyRef = inject(DestroyRef);

  /** Rubric templates ask the ADMIN role in llm-service, not the calibration read code. */
  readonly canManageTemplates = computed(() => this.permissions.can('viewAiRubricTemplates'));
  readonly canReadGoldenSet = computed(() => this.permissions.can('viewInstitutionalGoldenSet'));

  /** Help of the heading of the page. */
  protected readonly help = GOLDEN_SET_PROFILE_HELP_TOPICS;

  /** Reactive query of the profile (raw free object; undefined while loading). */
  readonly profile = this.service.profileResource();

  /** Every rubric template and every institutional golden set; only the published ones are picked. */
  readonly templates = this.templatesService.templatesResource();
  readonly goldenSets = this.goldenSetsService.goldenSetsResource();

  /** Lines of the profile to show; empty while there is no profile. */
  readonly entries = computed<ProfileEntry[]>(() =>
    this.profile.error() ? [] : toProfileEntries(this.profile.value()),
  );

  /** The profile lines as label–value pairs; a version id shows its name when the page knows it. */
  readonly profileItems = computed<GenericDataItem[]>(() => {
    this.i18n.lang();
    return this.entries().map(entry => ({
      label: this.labelOf(entry.key),
      value: this.nameOf(entry.key, entry.value),
    }));
  });

  /** What to tell the ADMIN when the profile query failed; null while it did not. */
  readonly failure = computed<CalibrationNotice | null>(() => {
    const error = this.profile.error();
    return error && !isMissingProfile(error)
      ? describeCalibrationError(error, this.i18n, 'load')
      : null;
  });

  /**
   * The saved profile is known: it loaded, or llm-service said there is none (404). Until then the
   * form stays closed, so a save never replaces a profile the admin has not seen. Once known, the
   * reload after a save keeps it open (and its "saved" notice on screen); only a failure closes it.
   */
  readonly profileKnown = linkedSignal<{ settled: boolean; failed: boolean }, boolean>({
    source: () => ({
      settled: !this.profile.isLoading() || this.profile.hasValue(),
      failed: this.failure() !== null,
    }),
    computation: ({ settled, failed }, previous) =>
      !failed && (settled || (previous?.value ?? false)),
  });

  /**
   * Every rubric template version by id, published or not: the saved profile may point to one a
   * newer version replaced, and it is still named instead of shown as an id.
   */
  private readonly rubricNames = computed(
    () =>
      new Map(
        (this.templates.value()?.items ?? []).map(item => [
          item.id,
          this.i18n.t('admin.calibration.profile.form.versionOf', {
            name: item.name,
            version: item.version,
          }),
        ]),
      ),
  );

  /** Every institutional golden set version by id, with how many cases it carries. */
  private readonly goldenSetNames = computed(
    () =>
      new Map(
        (this.goldenSets.value()?.items ?? []).map(item => [
          item.id,
          this.i18n.t('admin.calibration.profile.form.goldenSetOf', {
            name: item.name,
            version: item.version,
            count: item.cases?.length ?? 0,
          }),
        ]),
      ),
  );

  /** Published templates, newest version of each family first. */
  readonly rubricOptions = computed<GenericSelectOption[]>(() =>
    [...(this.templates.value()?.items ?? [])]
      .filter(item => item.state === 'PUBLISHED')
      .sort((a, b) => a.name.localeCompare(b.name) || b.version - a.version)
      .map(item => ({ value: item.id, label: this.rubricNames().get(item.id) ?? item.id })),
  );

  /** Published institutional golden sets, with how many cases each one carries. */
  readonly goldenSetOptions = computed<GenericSelectOption[]>(() =>
    [...(this.goldenSets.value()?.items ?? [])]
      .filter(item => item.state === 'PUBLISHED')
      .sort((a, b) => a.name.localeCompare(b.name) || b.version - a.version)
      .map(item => ({ value: item.id, label: this.goldenSetNames().get(item.id) ?? item.id })),
  );

  /**
   * The picks start on the saved profile, or on the first published version while there is no
   * profile yet (so the first one can be saved), and follow it until the admin changes them. A
   * saved version that is no longer published is not among the options: the pick starts on the
   * first one, so the select shows the value it holds and the change can be saved.
   */
  readonly rubricChoice = linkedSignal(() =>
    initialPick(this.currentId(RUBRIC_FIELDS), this.rubricOptions()),
  );
  readonly goldenSetChoice = linkedSignal(() =>
    initialPick(this.currentId(GOLDEN_SET_FIELDS), this.goldenSetOptions()),
  );

  /** One of the two lists failed: the admin sees the failure and a retry, not "nothing to pick". */
  readonly listsFailed = computed(() => !!this.templates.error() || !!this.goldenSets.error());
  readonly listsLoading = computed(() => this.templates.isLoading() || this.goldenSets.isLoading());

  readonly saving = signal(false);
  readonly saved = signal(false);
  readonly saveError = signal<string | null>(null);

  /** Both lists answered and at least one published version exists in each. */
  readonly canPick = computed(
    () => this.rubricOptions().length > 0 && this.goldenSetOptions().length > 0,
  );
  readonly dirty = computed(
    () =>
      this.rubricChoice() !== this.currentId(RUBRIC_FIELDS) ||
      this.goldenSetChoice() !== this.currentId(GOLDEN_SET_FIELDS),
  );

  /**
   * Reloads the profile after a failure.
   */
  reload(): void {
    this.profile.reload();
  }

  /** Reloads the rubric templates and the golden sets after a failure. */
  reloadLists(): void {
    this.templates.reload();
    this.goldenSets.reload();
  }

  /** @param id the rubric picked; a change after a save hides the "saved" notice */
  pickRubric(id: string): void {
    this.rubricChoice.set(id);
    this.saved.set(false);
  }

  /** @param id the golden set picked; a change after a save hides the "saved" notice */
  pickGoldenSet(id: string): void {
    this.goldenSetChoice.set(id);
    this.saved.set(false);
  }

  /** Saves the picked pair; the next institutional calibration uses it. */
  save(): void {
    if (this.saving() || !this.profileKnown()) {
      return;
    }
    const rubricVersionId = this.rubricChoice();
    const goldenSetVersionId = this.goldenSetChoice();
    this.saved.set(false);
    if (!rubricVersionId || !goldenSetVersionId) {
      this.saveError.set(this.i18n.t('admin.calibration.profile.form.missing'));
      return;
    }
    this.saving.set(true);
    this.saveError.set(null);
    this.service
      .configure({ goldenSetVersionId, rubricVersionId })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.saved.set(true);
          this.profile.reload();
        },
        error: (error: unknown) => {
          this.saving.set(false);
          this.saveError.set(describeCalibrationError(error, this.i18n, 'save').message);
        },
      });
  }

  /**
   * Name of a profile field in the active language.
   *
   * @param key the field as T07 sends it.
   * @returns the name to show, or the field itself when it is not known.
   */
  labelOf(key: string): string {
    const labelKey = profileLabelKeyOf(key);
    return labelKey ? this.i18n.t(labelKey) : key;
  }

  /** @param fields the spellings of a profile field @returns the id the saved profile holds */
  private currentId(fields: ReadonlySet<string>): string {
    return this.entries().find(entry => fields.has(entry.key))?.value ?? '';
  }

  /**
   * The name of the version an id points to, published or replaced, when one of the lists knows
   * it; the id otherwise.
   */
  private nameOf(key: string, value: string): string {
    const names = RUBRIC_FIELDS.has(key)
      ? this.rubricNames()
      : GOLDEN_SET_FIELDS.has(key)
        ? this.goldenSetNames()
        : null;
    return names?.get(value) ?? value;
  }
}
