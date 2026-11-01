import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  model,
  signal,
} from '@angular/core';

import {
  GenericCallout,
  GenericButton,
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
import { TechnologySelectionStore } from '../../practical-challenges/data-access/technology-selection.store';
import { ChallengeType as PracticalChallengeType } from '../../practical-challenges/data-access/practical-challenges.models';
import { LanguageCatalogNoticeComponent } from '../../practical-challenges/ui/language-catalog-notice/language-catalog-notice.component';
import { TechnologyCompositionSummaryComponent } from '../../practical-challenges/ui/technology-composition-summary/technology-composition-summary.component';
import { TechnologySelectorComponent } from '../../practical-challenges/ui/technology-selector/technology-selector.component';
import { WebStackCatalogNoticeComponent } from '../../practical-challenges/ui/web-stack-catalog-notice/web-stack-catalog-notice.component';
import { WebStackSelectorComponent } from '../../practical-challenges/ui/web-stack-selector/web-stack-selector.component';

@Component({
  selector: 'app-challenge-definition-card',
  standalone: true,
  imports: [
    GenericCallout,
    GenericButton,
    GenericCarousel,
    GenericSegmented,
    GenericSelect,
    GenericTooltip,
    ChallengeRichTextFieldComponent,
    TPipe,
    FieldHelpComponent,
    LanguageCatalogNoticeComponent,
    TechnologyCompositionSummaryComponent,
    TechnologySelectorComponent,
    WebStackCatalogNoticeComponent,
    WebStackSelectorComponent,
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
  readonly frontendKind = model('none');
  protected readonly languageCatalog = inject(LanguageCatalogService);
  /** The pick and the backend's answer; provided by the page so the page can read them too. */
  protected readonly selection = inject(TechnologySelectionStore);
  protected readonly reasons = computed(() =>
    Object.fromEntries(
      this.selection.options().map(option => [option.id, this.selection.disabledReason(option)]),
    ),
  );
  protected readonly availableCount = computed(
    () => this.selection.options().filter(option => option.available).length,
  );
  /**
   * Whether the card reads and shows the stacks of the backend: only a practical challenge being
   * authored shows them, and a read-only card pays nothing for a catalog it cannot change.
   */
  protected readonly offersStacks = computed(
    () => this.type() === 'PRACTICAL' && !this.hidePracticalFields() && !this.readOnly(),
  );

  readonly disabled = input(false);
  readonly isTypeLocked = input(false);
  readonly hidePracticalFields = input(false);
  readonly readOnly = input(false);
  readonly titleError = input('');
  /** Selects the hint for a title inherited from a roadmap node. */
  readonly titleFromNode = input(false);
  readonly descriptionError = input('');
  readonly typeError = input('');
  readonly difficultyError = input('');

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
  readonly pendingSql = signal<string | null>(null);

  constructor() {
    // The stack catalog is only paid for by the card that offers a stack: a challenge being
    // edited, or a theoretical one, never reads it.
    effect(() => {
      if (this.offersStacks()) this.selection.openStacks();
    });
  }

  onTechnologyToggled(id: string, checked: boolean): void {
    const option = this.selection.options().find(entry => entry.id === id);
    if (checked && option?.kind === 'neutral' && this.opensStandaloneSql()) {
      if (this.selection.selection().length > 0) this.pendingSql.set(id);
      else this.applyStandaloneSql(id);
      return;
    }
    this.pendingSql.set(null);
    this.selection.toggle(id, checked);
    if (!checked) this.dropPersistenceWithoutJava();
  }

  confirmSql(): void {
    const id = this.pendingSql();
    if (!id) return;
    this.pendingSql.set(null);
    this.applyStandaloneSql(id);
  }

  /** Whether ticking SQL starts a SQL-only exercise instead of the database of a Java project. */
  private opensStandaloneSql(): boolean {
    return (
      !this.selection.singleTechnology() &&
      this.practicalType() !== String(PracticalChallengeType.SqlQuery)
    );
  }

  /** SQL on its own replaces whatever was ticked. */
  private applyStandaloneSql(id: string): void {
    this.selection.replace([]);
    this.selection.toggle(id, true);
  }

  /** H2 only lives inside a Java app: unticking the last Java takes it out too. */
  private dropPersistenceWithoutJava(): void {
    const options = this.selection.options();
    const picked = this.selection.selection();
    const hasJava = options.some(o => o.language === 'JAVA' && picked.includes(o.id));
    const h2 = options.find(o => o.kind === 'persistence' && picked.includes(o.id));
    if (!hasJava && h2) this.selection.toggle(h2.id, false);
  }

  cancelSql(): void {
    this.pendingSql.set(null);
  }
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
}
