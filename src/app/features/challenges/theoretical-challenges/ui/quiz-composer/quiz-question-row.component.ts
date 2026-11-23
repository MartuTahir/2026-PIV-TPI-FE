import {
  afterNextRender,
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericDropdown,
  GenericInput,
  GenericMenuItem,
  GenericSelect,
  GenericSelectOption,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';
import { formatCents } from '../../data-access/grade-scale';
import { CUSTOM_POINTS_VALUE, pointsFormatProblem, toCents } from '../../data-access/quiz-points';
import { QuizQuestionRow } from './quiz-composer.models';

/** The mark of the «Personalizado» item: a pencil, the one glyph an option of the select can show. */
const CUSTOM_POINTS_MARK = '✎';

/**
 * One question of the quiz being composed, in a single line: position, statement, type, its
 * points (automatic or fixed by hand) and the edit and remove actions. The drag handle is
 * projected, so the page keeps owning the order.
 */
@Component({
  selector: 'li[app-quiz-question-row]',
  imports: [GenericBadge, GenericButton, GenericDropdown, GenericInput, GenericSelect, TPipe],
  templateUrl: './quiz-question-row.component.html',
  styleUrl: './quiz-question-row.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.is-menu]': 'menuLayout()' },
})
export class QuizQuestionRowComponent {
  private readonly i18n = inject(I18nPort);
  private readonly injector = inject(Injector);
  private readonly customField = viewChild<unknown, ElementRef<HTMLElement>>('customField', {
    read: ElementRef,
  });

  readonly row = input.required<QuizQuestionRow>();

  /** The values the points select offers, computed by the page: what the other questions leave. */
  readonly pointsOptions = input<GenericSelectOption[]>([]);

  /** The most this question may take, in cents of the scale: a free-typed value above it is refused. */
  readonly pointsMaxCents = input<number | undefined>(undefined);

  /** The points picked by the professor: they fix the value of this question. */
  readonly pointsChange = output<string>();

  /** Switches the points between fixed by hand and filled in automatically. */
  readonly lockToggle = output<void>();

  readonly edit = output<void>();

  readonly remove = output<void>();

  /**
   * The new challenge wizard's row (Figma 2.8b): the type and categories as one line, the points
   * beside «Puntos», and the lock, the order and the edit in a ⋮ menu instead of their own buttons.
   */
  readonly menuLayout = input(false);

  /** Whether the question is the last one, so the menu does not offer to move it down. */
  readonly last = input(false);
  /** Read-only view: disables points editing and hides row actions. */
  readonly readOnly = input(false, { transform: booleanAttribute });

  /** The menu moved the question one place up (-1) or down (1). */
  readonly move = output<-1 | 1>();

  /** «Tipo · Categoría · …», the line under the statement in the menu layout. */
  readonly metaLine = computed(() =>
    [this.row().typeLabel, ...(this.row().categories ?? [])].join(' · '),
  );

  /** The entries of the ⋮ menu, in the order Figma's menu lists them. */
  readonly menuItems = computed<GenericMenuItem[]>(() => {
    this.i18n.lang();
    const current = this.row();
    return [
      { id: 'edit', label: this.i18n.t('myQuiz.actions.edit') },
      {
        id: 'lock',
        label: this.i18n.t(
          current.locked ? 'myQuiz.wizard.unlockPoints' : 'myQuiz.wizard.lockPoints',
        ),
      },
      { id: 'up', label: this.i18n.t('myQuiz.wizard.moveUp'), disabled: current.position === 1 },
      { id: 'down', label: this.i18n.t('myQuiz.wizard.moveDown'), disabled: this.last() },
      { id: 'remove', label: this.i18n.t('myQuiz.actions.remove'), danger: true },
    ];
  });

  /** Runs the entry picked in the ⋮ menu. */
  onMenuSelect(item: GenericMenuItem): void {
    if (this.readOnly()) return;
    if (item.id === 'edit') this.edit.emit();
    else if (item.id === 'lock') this.lockToggle.emit();
    else if (item.id === 'up') this.move.emit(-1);
    else if (item.id === 'down') this.move.emit(1);
    else if (item.id === 'remove') this.remove.emit();
  }

  /** Whether «Personalizado» is picked and its field is open under the select. */
  readonly customOpen = signal(false);
  readonly customDraft = signal('');
  readonly customError = signal('');

  /** The page's values, then «Personalizado» as the last item of the select. */
  readonly selectOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return [
      ...this.pointsOptions(),
      {
        value: CUSTOM_POINTS_VALUE,
        label: this.i18n.t('myQuiz.composer.customPoints'),
        marker: CUSTOM_POINTS_MARK,
      },
    ];
  });

  /** The option the select shows: «Personalizado» while its field is open, else the value of the question. */
  readonly selectedValue = computed(() => {
    if (this.customOpen()) return CUSTOM_POINTS_VALUE;
    const current = this.row().pointsInput;
    const cents = toCents(current);
    // The page writes its values in the locale's form ("12,25"): the same amount typed as "12" is that option.
    return (
      this.pointsOptions().find(option => cents > 0 && toCents(option.value) === cents)?.value ??
      current
    );
  });

  /** The professor picked a value of the select; «Personalizado» opens the field instead. */
  onPointsPick(value: string): void {
    if (this.readOnly()) return;
    if (value !== CUSTOM_POINTS_VALUE) {
      this.pointsChange.emit(value);
      return;
    }
    this.customDraft.set(this.row().pointsInput);
    this.customError.set('');
    this.customOpen.set(true);
    afterNextRender(() => this.customField()?.nativeElement.querySelector('input')?.focus(), {
      injector: this.injector,
    });
  }

  /** Confirms the free-typed points: they fix the question as a value of the select would. */
  confirmCustom(): void {
    if (!this.customOpen()) return;
    const problem = this.customProblem(this.customDraft());
    if (problem) {
      this.customError.set(problem);
      return;
    }
    const text = formatCents(toCents(this.customDraft()), this.i18n.locale());
    this.closeCustom();
    this.pointsChange.emit(text);
  }

  /** Leaves the field: an empty one is dropped, a typed one is confirmed when it is valid. */
  onCustomFocusOut(): void {
    if (!this.customDraft().trim()) this.cancelCustom();
    else this.confirmCustom();
  }

  /** Drops the free-typed points: the select shows the value the question had. */
  cancelCustom(): void {
    if (this.customOpen()) this.closeCustom();
  }

  private closeCustom(): void {
    this.customOpen.set(false);
    this.customError.set('');
  }

  private customProblem(raw: string): string {
    const problem = pointsFormatProblem(raw);
    if (problem) return this.i18n.t(`myQuiz.pointsErrors.${problem}`);
    const max = this.pointsMaxCents();
    if (max !== undefined && toCents(raw) > max) {
      return this.i18n.t('myQuiz.pointsErrors.aboveMax', {
        max: formatCents(max, this.i18n.locale()),
      });
    }
    return '';
  }
}
