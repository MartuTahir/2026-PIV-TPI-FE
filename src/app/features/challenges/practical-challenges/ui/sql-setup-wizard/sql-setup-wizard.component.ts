import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { BreakpointObserver } from '@angular/cdk/layout';

import { map } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericCodeBlock,
  GenericConfirmModal,
  GenericDisclosure,
  GenericIcon,
  GenericInput,
  GenericModal,
  GenericOptionCards,
  GenericSelect,
  GenericSpinner,
  GenericStepper,
  GenericSwitch,
  GenericTextarea,
  GenericTitle,
  type GenericOptionCard,
  type GenericSelectOption,
  type GenericStep,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../../core/i18n';

import {
  SQL_MAX_DATASETS,
  SqlAnswerKeyDraft,
  SqlDatasetDraft,
  needsVerifyQuery,
  nextDatasetId,
} from '../../data-access/sql-answer-key';
import {
  SQL_SETUP_STEPS,
  SQL_TITLE_MAX_LENGTH,
  SqlReferenceCheck,
  SqlSetupField,
  SqlSetupProblem,
  sqlSetupProblems,
} from '../../data-access/sql-setup';
import { MarkdownViewerComponent } from '../markdown-viewer/markdown-viewer.component';
import { SqlCodeFieldComponent } from '../sql-code-field/sql-code-field.component';

/** Below this width the steps go in a row above the card instead of a column beside it. */
const NARROW_QUERY = '(max-width: 40rem)';

/**
 * Setup of an SQL challenge in three steps: what the student has to solve (name, statement, kind
 * of task and the text the editor starts with), the tables and data it works on, and how it is
 * graded (reference solution, the state of its run on the server and the comparison rules). The
 * steps can be visited in any order; saving checks everything and takes the professor to the first
 * field to fix. "Vista del alumno" shows what the student will read. It only emits changes: the
 * page keeps the working copy and saves it.
 */
@Component({
  selector: 'app-sql-setup-wizard',
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericCodeBlock,
    GenericConfirmModal,
    GenericDisclosure,
    GenericIcon,
    GenericInput,
    GenericModal,
    GenericOptionCards,
    GenericSelect,
    GenericSpinner,
    GenericStepper,
    GenericSwitch,
    GenericTextarea,
    GenericTitle,
    MarkdownViewerComponent,
    OverlayFocusDirective,
    SqlCodeFieldComponent,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './sql-setup-wizard.component.html',
  styleUrl: './sql-setup-wizard.component.css',
})
export class SqlSetupWizardComponent {
  /** Name of the challenge. */
  readonly exerciseName = input.required<string>();

  /** Statement the student reads. */
  readonly statement = input.required<string>();

  /** The answer key being edited. */
  readonly keyDraft = input.required<SqlAnswerKeyDraft>();

  /** Text the student's editor starts with; empty when there is none. */
  readonly starter = input('');

  /** Whether the save is running. */
  readonly saving = input(false);

  /** Why the last save failed, empty when it did not. */
  readonly saveError = input('');

  /** State of the run of the reference solution on the server. */
  readonly reference = input<SqlReferenceCheck>({ status: 'unsaved' });

  readonly exerciseNameChange = output<string>();
  readonly statementChange = output<string>();
  readonly keyChange = output<SqlAnswerKeyDraft>();
  readonly starterChange = output<string>();

  /** Asks to save everything; it is only emitted when nothing is missing. */
  readonly save = output<void>();

  /** Asks the server to check the saved content again. */
  readonly checkReference = output<void>();

  private readonly i18n = inject(I18nPort);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  protected readonly titleMaxLength = SQL_TITLE_MAX_LENGTH;
  protected readonly totalSteps = SQL_SETUP_STEPS.length;

  /** Position of the step on the screen, from 0. */
  protected readonly step = signal(0);

  /** Whether a save was asked, so every missing field says what it needs. */
  protected readonly attempted = signal(false);

  protected readonly previewOpen = signal(false);
  protected readonly starterOpen = signal(false);
  protected readonly hiddenOpen = signal(false);
  protected readonly moreOpen = signal(false);

  /** Position of the hidden dataset waiting for the confirmation of its removal. */
  protected readonly pendingRemoval = signal<number | null>(null);

  protected readonly narrow = toSignal(
    inject(BreakpointObserver)
      .observe(NARROW_QUERY)
      .pipe(map(state => state.matches)),
    { initialValue: false },
  );

  protected readonly steps = computed<GenericStep[]>(() => {
    this.i18n.lang();
    // TODO(ui-kit#263): pass the one-line description of each step once GenericStep has it.
    return SQL_SETUP_STEPS.map(id => ({
      id,
      label: this.i18n.t(`sqlSetup.steps.${id}.label`),
    }));
  });

  protected readonly stepId = computed(() => SQL_SETUP_STEPS[this.step()]);

  protected readonly stepName = computed(() => {
    this.i18n.lang();
    return this.i18n.t(`sqlSetup.steps.${this.stepId()}.label`);
  });

  protected readonly kindOptions = computed<GenericOptionCard[]>(() => {
    this.i18n.lang();
    return (['QUERY', 'DML', 'DDL'] as const).map(kind => ({
      value: kind,
      title: this.i18n.t(`sqlSetup.kind.${kind}.title`),
      description: this.i18n.t(`sqlSetup.kind.${kind}.description`),
    }));
  });

  protected readonly columnNameOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return (['MATCH', 'IGNORE'] as const).map(mode => ({
      value: mode,
      label: this.i18n.t(`sqlSetup.compare.columnModes.${mode}`),
    }));
  });

  protected readonly scoringOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return (['ALL_OR_NOTHING', 'PROPORTIONAL'] as const).map(mode => ({
      value: mode,
      label: this.i18n.t(`sqlAuthoring.scoringModes.${mode}`),
    }));
  });

  protected readonly verifyNeeded = computed(() => needsVerifyQuery(this.keyDraft().kind));

  /** The data of the visible dataset, the one the student sees and runs on. */
  protected readonly visibleSeed = computed(() => this.keyDraft().datasets[0]?.seed ?? '');

  /** The hidden datasets, graded on submission. */
  protected readonly hiddenDatasets = computed(() => this.keyDraft().datasets.slice(1));

  protected readonly canAddDataset = computed(
    () => this.keyDraft().datasets.length < SQL_MAX_DATASETS,
  );

  protected readonly problems = computed<SqlSetupProblem[]>(() =>
    sqlSetupProblems(this.exerciseName(), this.statement(), this.keyDraft()),
  );

  /** The problems the professor has to see: all of them once a save was asked. */
  protected readonly shownProblems = computed(() => (this.attempted() ? this.problems() : []));

  protected readonly previewTitle = computed(() => {
    this.i18n.lang();
    return this.exerciseName().trim() || this.i18n.t('sqlSetup.preview.untitled');
  });

  /** Label of the main button of the footer: the next step, or the save on the last one. */
  protected readonly nextLabel = computed(() => {
    this.i18n.lang();
    if (this.step() < this.totalSteps - 1) {
      return this.i18n.t(`sqlSetup.next.${SQL_SETUP_STEPS[this.step() + 1]}`);
    }
    return this.i18n.t(this.saving() ? 'sqlSetup.saving' : 'sqlSetup.save');
  });

  protected readonly isLastStep = computed(() => this.step() === this.totalSteps - 1);

  /**
   * What to fix in a field, once a save was asked.
   * @param field the field
   * @returns the translated message, empty when the field is fine
   */
  protected errorOf(field: SqlSetupField): string {
    const problem = this.shownProblems().find(item => item.field === field);
    return problem ? this.i18n.t(problem.messageKey, problem.params) : '';
  }

  /**
   * Text of a problem with the step it belongs to, for the list of what is missing.
   * @param problem the problem
   * @returns "Paso N · message"
   */
  protected problemText(problem: SqlSetupProblem): string {
    return this.i18n.t('sqlSetup.review.item', {
      step: SQL_SETUP_STEPS.indexOf(problem.step) + 1,
      message: this.i18n.t(problem.messageKey, problem.params),
    });
  }

  /**
   * Shows a step and takes the focus to its title, so the keyboard and the screen reader start
   * at the top of what changed.
   * @param index position of the step
   */
  protected goTo(index: number): void {
    if (index < 0 || index >= this.totalSteps) return;
    this.step.set(index);
    afterNextRender(
      () => this.host.nativeElement.querySelector<HTMLElement>('#sql-setup-step-title')?.focus(),
      { injector: this.injector },
    );
  }

  /** The main button: the next step, or the save on the last one. */
  protected next(): void {
    if (this.isLastStep()) {
      this.trySave();
      return;
    }
    this.goTo(this.step() + 1);
  }

  protected back(): void {
    this.goTo(this.step() - 1);
  }

  /** Saves when nothing is missing; otherwise opens the step of the first problem on its field. */
  protected trySave(): void {
    if (this.saving()) return;
    this.attempted.set(true);
    const first = this.problems()[0];
    if (!first) {
      this.save.emit();
      return;
    }
    if (first.field === 'datasets') this.hiddenOpen.set(true);
    if (first.field === 'tolerance') this.moreOpen.set(true);
    this.step.set(SQL_SETUP_STEPS.indexOf(first.step));
    afterNextRender(() => this.focusField(first.field), { injector: this.injector });
  }

  /**
   * Applies a partial change to the key.
   * @param change fields that change
   */
  protected patch(change: Partial<SqlAnswerKeyDraft>): void {
    this.keyChange.emit({ ...this.keyDraft(), ...change });
  }

  /**
   * Changes the kind of task, ignoring a value the cards cannot offer.
   * @param value kind picked in the cards
   */
  protected setKind(value: string | undefined): void {
    if (value === 'QUERY' || value === 'DML' || value === 'DDL') this.patch({ kind: value });
  }

  /**
   * Changes how the column labels are compared.
   * @param value mode picked in the select
   */
  protected setColumnNames(value: string): void {
    if (value === 'MATCH' || value === 'IGNORE') this.patch({ columnNames: value });
  }

  /**
   * Changes how the datasets add up.
   * @param value mode picked in the select
   */
  protected setScoring(value: string): void {
    if (value === 'ALL_OR_NOTHING' || value === 'PROPORTIONAL') this.patch({ scoringMode: value });
  }

  /**
   * Applies a partial change to one dataset.
   * @param index position of the dataset, 0 being the visible one
   * @param change fields that change
   */
  protected patchDataset(index: number, change: Partial<SqlDatasetDraft>): void {
    this.patch({
      datasets: this.keyDraft().datasets.map((dataset, position) =>
        position === index ? { ...dataset, ...change } : dataset,
      ),
    });
  }

  /** Adds an empty hidden dataset and keeps their list open. */
  protected addDataset(): void {
    if (!this.canAddDataset()) return;
    this.hiddenOpen.set(true);
    this.patch({
      datasets: [...this.keyDraft().datasets, { id: nextDatasetId(this.keyDraft()), seed: '' }],
    });
  }

  /** Removes the hidden dataset the professor confirmed. The visible one cannot be removed. */
  protected confirmRemoval(): void {
    const index = this.pendingRemoval();
    this.pendingRemoval.set(null);
    if (index === null || index === 0) return;
    this.patch({ datasets: this.keyDraft().datasets.filter((_, position) => position !== index) });
  }

  /**
   * Takes the focus to the control of a field: its input, or the text area of its editor.
   * @param field the field
   */
  private focusField(field: SqlSetupField): void {
    this.host.nativeElement
      .querySelector<HTMLElement>(`[data-field="${field}"] :is(input, textarea)`)
      ?.focus();
  }
}
