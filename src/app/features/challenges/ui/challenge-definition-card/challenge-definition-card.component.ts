import {
  ChangeDetectionStrategy,
  ElementRef,
  Component,
  computed,
  inject,
  input,
  model,
  signal,
} from '@angular/core';

import {
  GenericDateField,
  GenericSegmented,
  GenericSegmentedOption,
  GenericSelect,
  GenericSelectOption,
  GenericTimeField,
} from '@2026-p4-fe/ui';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { DifficultyOption } from '../difficulty-carousel/difficulty-carousel.component';
import { ChallengeRichTextFieldComponent } from '../challenge-rich-text-field/challenge-rich-text-field.component';

@Component({
  selector: 'app-challenge-definition-card',
  standalone: true,
  imports: [
    GenericDateField,
    GenericSegmented,
    GenericSelect,
    GenericTimeField,
    ChallengeRichTextFieldComponent,
    TPipe,
  ],
  templateUrl: './challenge-definition-card.component.html',
  styleUrl: './challenge-definition-card.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeDefinitionCardComponent {
  private readonly i18n = inject(I18nPort);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  readonly title = model('');
  readonly description = model('');
  readonly type = model<'PRACTICAL' | 'THEORETICAL'>('PRACTICAL');
  readonly difficulty = model<'BASIC' | 'MEDIUM' | 'ADVANCED'>('MEDIUM');
  readonly practicalType = model('');
  readonly programmingLanguage = model('');
  readonly opensDate = model('');
  readonly opensTime = model('');
  readonly deadlineDate = model('');
  readonly deadlineTime = model('');
  readonly mode = model<'rich' | 'manual'>('rich');
  readonly practicalTypeOptions = input<{ value: string; label: string }[]>([]);
  readonly languageOptions = input<{ value: string; label: string }[]>([]);
  readonly disabled = input(false);
  readonly isTypeLocked = input(false);
  readonly hidePracticalFields = input(false);
  readonly readOnly = input(false);
  readonly titleError = input('');
  readonly descriptionError = input('');
  readonly deadlineError = input('');
  readonly opensAtError = input('');
  readonly typeError = input('');
  readonly difficultyError = input('');
  readonly today = localDateToday();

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

  readonly segmentedDifficultyOptions = computed<GenericSegmentedOption[]>(() => {
    this.i18n.lang();
    const isDisabled = this.disabled() || this.readOnly();
    return [
      {
        value: 'BASIC',
        label: this.i18n.t('teacherCatalog.difficulties.BASIC'),
        disabled: isDisabled,
      },
      {
        value: 'MEDIUM',
        label: this.i18n.t('teacherCatalog.difficulties.MEDIUM'),
        disabled: isDisabled,
      },
      {
        value: 'ADVANCED',
        label: this.i18n.t('teacherCatalog.difficulties.ADVANCED'),
        disabled: isDisabled,
      },
    ];
  });

  readonly difficultyOptions = computed<readonly DifficultyOption[]>(() => {
    this.i18n.lang();
    return [
      { value: 'BASIC', label: this.i18n.t('teacherCatalog.difficulties.BASIC') },
      { value: 'MEDIUM', label: this.i18n.t('teacherCatalog.difficulties.MEDIUM') },
      { value: 'ADVANCED', label: this.i18n.t('teacherCatalog.difficulties.ADVANCED') },
    ];
  });

  readonly openingOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return [
      {
        value: 'publish',
        label: this.i18n.t('challengeCreate.ui.definition.openPublish'),
      },
      {
        value: 'date',
        label: this.i18n.t('challengeCreate.ui.definition.openDate'),
      },
    ];
  });

  readonly deadlineOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return [
      { value: '7', label: this.i18n.t('challengeCreate.ui.definition.due7') },
      { value: '14', label: this.i18n.t('challengeCreate.ui.definition.due14') },
      { value: '30', label: this.i18n.t('challengeCreate.ui.definition.due30') },
      { value: 'custom', label: this.i18n.t('challengeCreate.ui.definition.dueCustom') },
      { value: 'none', label: this.i18n.t('challengeCreate.ui.definition.dueNone') },
    ];
  });

  readonly openingMode = computed(() => (this.opensDate() ? 'date' : 'publish'));
  readonly deadlineMode = signal<'7' | '14' | '30' | 'custom' | 'none'>('7');
  private readonly deadlineModeTouched = signal(false);
  readonly visibleDeadlineMode = computed(() => {
    if (this.deadlineModeTouched()) return this.deadlineMode();
    const date = this.deadlineDate();
    if (!date) return this.deadlineMode();
    const difference = Math.round(
      (new Date(`${date}T12:00:00`).getTime() - new Date(`${this.today}T12:00:00`).getTime()) /
        86_400_000,
    );
    return (['7', '14', '30'].includes(String(difference)) ? String(difference) : 'custom') as
      '7' | '14' | '30' | 'custom';
  });
  readonly formatHidden = signal(false);
  readonly dueHint = computed(() => {
    this.i18n.lang();
    const dateValue = this.deadlineDate();
    if (!dateValue) return this.i18n.t('challengeCreate.ui.definition.dueAnytime');
    const date = new Date(`${dateValue}T12:00:00`);
    const weekdays = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
    const [year, month, day] = dateValue.split('-').map(Number);
    return `${this.i18n.t('challengeCreate.ui.definition.dueDatePrefix')} ${weekdays[date.getDay()]} ${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year} ${this.i18n.t('challengeCreate.ui.definition.dueAt')} ${this.deadlineTime() || '23:59'}.`;
  });

  onModeKeydown(event: KeyboardEvent, editor: ChallengeRichTextFieldComponent): void {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key))
      return;
    event.preventDefault();
    const mode =
      event.key === 'Home'
        ? 'rich'
        : event.key === 'End'
          ? 'manual'
          : this.mode() === 'rich'
            ? 'manual'
            : 'rich';
    editor.setMode(mode);
    (event.currentTarget as HTMLElement)
      .querySelector<HTMLButtonElement>(`[data-mode="${mode}"]`)
      ?.focus();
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

  setOpeningMode(mode: string): void {
    if (mode === 'publish') {
      this.opensDate.set('');
      this.opensTime.set('');
    } else {
      if (!this.opensDate()) this.opensDate.set(this.today);
      setTimeout(() =>
        this.host.nativeElement.querySelector<HTMLElement>('.opens-at input')?.focus(),
      );
    }
  }

  setDeadlineMode(value: string): void {
    if (!['none', 'custom', '7', '14', '30'].includes(value)) return;
    const mode = value as 'none' | 'custom' | '7' | '14' | '30';
    this.deadlineMode.set(mode);
    this.deadlineModeTouched.set(true);
    if (mode === 'none') {
      this.deadlineDate.set('');
      this.deadlineTime.set('');
      return;
    }
    if (mode === 'custom') {
      if (!this.deadlineDate()) {
        this.deadlineDate.set(this.today);
        this.deadlineTime.set('23:59');
      }
      setTimeout(() =>
        this.host.nativeElement.querySelector<HTMLElement>('.due-at input')?.focus(),
      );
      return;
    }
    const date = new Date();
    date.setDate(date.getDate() + Number(mode));
    this.deadlineDate.set(localDateToday(date));
    this.deadlineTime.set('23:59');
  }

  setDeadlineDateValue(value: string): void {
    this.deadlineDate.set(value);
    this.deadlineModeTouched.set(false);
    const date = value ? new Date(`${value}T12:00:00`) : null;
    const today = new Date(`${this.today}T12:00:00`);
    const days = date ? Math.round((date.getTime() - today.getTime()) / 86_400_000) : 0;
    this.deadlineMode.set(
      (['7', '14', '30'].includes(String(days)) ? String(days) : value ? 'custom' : 'none') as
        '7' | '14' | '30' | 'custom' | 'none',
    );
  }

  setDeadlineTimeValue(value: string): void {
    this.deadlineTime.set(value);
    if (value) this.setDeadlineDateValue(this.deadlineDate());
  }
}

function localDateToday(date: Date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
