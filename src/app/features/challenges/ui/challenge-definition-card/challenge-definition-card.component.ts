import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  model,
  signal,
} from '@angular/core';

import {
  GenericCarousel,
  GenericCarouselOption,
  GenericSegmented,
  GenericSegmentedOption,
  GenericSelect,
  GenericTooltip,
} from '@2026-p4-fe/ui';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { FieldHelpComponent } from '../field-help/field-help.component';
import { ChallengeRichTextFieldComponent } from '../challenge-rich-text-field/challenge-rich-text-field.component';
import { LanguageCatalogService } from '../../practical-challenges/data-access/language-catalog.service';
import { ProgrammingLanguage } from '../../practical-challenges/data-access/practical-challenges.models';

@Component({
  selector: 'app-challenge-definition-card',
  standalone: true,
  imports: [
    GenericCarousel,
    GenericSegmented,
    GenericSelect,
    GenericTooltip,
    ChallengeRichTextFieldComponent,
    TPipe,
    FieldHelpComponent,
  ],
  templateUrl: './challenge-definition-card.component.html',
  styleUrl: './challenge-definition-card.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeDefinitionCardComponent {
  private readonly i18n = inject(I18nPort);
  readonly title = model('');
  /** The typed title, shown as the card heading; empty keeps the generic heading. */
  readonly headerTitle = computed(() => this.title().trim());
  readonly description = model('');
  readonly type = model<'PRACTICAL' | 'THEORETICAL'>('PRACTICAL');
  readonly difficulty = model<'BASIC' | 'MEDIUM' | 'ADVANCED'>('MEDIUM');
  readonly practicalType = model('');
  readonly programmingLanguage = model('');
  readonly mode = model<'rich' | 'manual'>('rich');
  readonly practicalTypeOptions = input<{ value: string; label: string }[]>([]);
  readonly languageOptions = input<{ value: string; label: string }[]>([]);
  readonly frontendKind = model('none');
  private readonly languageCatalog = inject(LanguageCatalogService);

  readonly disabled = input(false);
  readonly isTypeLocked = input(false);
  readonly hidePracticalFields = input(false);
  readonly readOnly = input(false);
  /** Explanation of the chosen modality (what a bug-fixing challenge is), computed by the page. */
  readonly modalityHint = input('');
  readonly titleError = input('');
  readonly descriptionError = input('');
  readonly typeError = input('');
  readonly difficultyError = input('');

  readonly frontendKinds = computed(
    () =>
      this.languageCatalog.descriptor(this.programmingLanguage())?.availableFrontendKinds ?? [
        'none',
      ],
  );

  readonly offersFrontendChoices = computed(() =>
    this.frontendKinds().some(frontendKind => frontendKind !== 'none'),
  );

  /**
   * Whether the modality is asked. SQL has a single modality, the query, and the kind of task is
   * picked in the SQL setup, so its field would only repeat it.
   */
  readonly asksModality = computed(
    () => this.programmingLanguage() !== String(ProgrammingLanguage.Sql),
  );

  /**
   * A language can leave a single modality (JavaScript its algorithms, SQL its query): the field
   * stays on screen disabled and names that pair instead of silently forcing it.
   */
  readonly modalityLocked = computed(
    () => !this.asksModality() || this.practicalTypeOptions().length === 1,
  );

  /** Label of the chosen language, to name it in the reason its modality is locked. */
  readonly languageLabel = computed(
    () =>
      this.languageOptions().find(option => option.value === this.programmingLanguage())?.label ??
      this.programmingLanguage(),
  );

  readonly frontendOptions = computed(() => {
    this.i18n.lang();
    return this.frontendKinds().map(frontendKind => {
      const key = `practicalFrontend.options.${frontendKind}`;
      return {
        value: frontendKind,
        label: this.i18n.has(key) ? this.i18n.t(key) : frontendKind,
      };
    });
  });

  readonly modeOptions = computed<GenericSegmentedOption[]>(() => {
    this.i18n.lang();
    return [
      {
        value: 'rich',
        label: this.i18n.t('challengeCreate.richText.richMode'),
      },
      {
        value: 'manual',
        label: this.i18n.t('challengeCreate.richText.manualMode'),
      },
    ];
  });

  readonly typeOptions = computed<
    { value: 'PRACTICAL' | 'THEORETICAL'; label: string; disabled: boolean }[]
  >(() => {
    this.i18n.lang();
    return [
      {
        value: 'PRACTICAL',
        label: this.i18n.t('challengeCreate.ui.definition.practical'),
        disabled: this.disabled() || this.isTypeLocked(),
      },
      {
        value: 'THEORETICAL',
        label: this.i18n.t('challengeCreate.ui.definition.theoretical'),
        disabled: this.disabled() || this.isTypeLocked(),
      },
    ];
  });

  readonly difficultyOptions = computed<GenericCarouselOption[]>(() => {
    this.i18n.lang();
    return [
      { value: 'BASIC', label: this.i18n.t('teacherCatalog.difficulties.BASIC') },
      { value: 'MEDIUM', label: this.i18n.t('teacherCatalog.difficulties.MEDIUM') },
      { value: 'ADVANCED', label: this.i18n.t('teacherCatalog.difficulties.ADVANCED') },
    ];
  });

  readonly formatHidden = signal(false);
  onModeChange(mode: string, editor: ChallengeRichTextFieldComponent): void {
    const nextMode = mode as 'rich' | 'manual';
    this.mode.set(nextMode);
    editor.setMode(nextMode);
  }

  onTypeKeydown(event: KeyboardEvent): void {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key))
      return;
    event.preventDefault();
    const type =
      event.key === 'Home'
        ? 'PRACTICAL'
        : event.key === 'End'
          ? 'THEORETICAL'
          : this.type() === 'PRACTICAL'
            ? 'THEORETICAL'
            : 'PRACTICAL';
    if (this.disabled() || this.readOnly() || this.isTypeLocked()) return;
    this.type.set(type);
    (event.currentTarget as HTMLElement)
      .querySelector<HTMLButtonElement>(
        `button[role="radio"]:nth-child(${type === 'PRACTICAL' ? 1 : 2})`,
      )
      ?.focus();
  }

  onTypeChange(type: string): void {
    if (this.disabled() || this.readOnly() || this.isTypeLocked()) return;
    this.type.set(type as 'PRACTICAL' | 'THEORETICAL');
  }

  onDifficultyChange(difficulty: string): void {
    if (this.disabled() || this.readOnly()) return;
    this.difficulty.set(difficulty as 'BASIC' | 'MEDIUM' | 'ADVANCED');
  }

  onLanguageChange(language: string): void {
    if (this.disabled() || this.readOnly()) return;
    this.programmingLanguage.set(language);
    if (!this.frontendKinds().includes(this.frontendKind())) this.frontendKind.set('none');
  }
}
