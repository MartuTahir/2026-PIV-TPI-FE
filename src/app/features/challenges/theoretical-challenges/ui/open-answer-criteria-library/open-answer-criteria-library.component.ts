import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  model,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable } from 'rxjs';

import {
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericConfirmModal,
  GenericInput,
  GenericModal,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../../core/i18n';
import { httpStatusOf } from '../../../../../core/models/problem-details.model';
import { ToastService } from '../../../../../core/services/toast.service';
import { routeCohortId } from '../../data-access/course-bank';
import { MAX_CRITERIA, RubricRef } from '../../data-access/open-answer-rubric.models';
import {
  MAX_SAVED_RUBRIC_DESCRIPTION,
  MAX_SAVED_RUBRIC_NAME,
  SavedCriterion,
  SavedLibraryKind,
  SavedRubric,
} from '../../data-access/saved-library.models';
import {
  libraryCriterionProblems,
  loadCriterion,
  loadRubric,
  refreshCriterion,
  rubricRequest,
  unlinkCriteria,
  withSavedRefs,
} from '../../data-access/saved-library.rules';
import {
  SavedLibraryService,
  isLibraryRouteMissing,
} from '../../data-access/saved-library.service';
import {
  FieldErrors,
  OpenAnswerGradingCriterion,
  parseBackendError,
} from '../../data-access/theory-bank.models';
import { OpenAnswerCriteriaEditorComponent } from '../open-answer-criteria-editor/open-answer-criteria-editor.component';
import { SavedLibraryPickerComponent } from '../saved-library-picker/saved-library-picker.component';

const KEY = 'theoretical.rubric.library';
const ROW_FIELD = /^criteria\[(\d+)\]\.\w+$/;

/** One problem of a rubric save, with the fix the professor can apply from the dialog. */
interface RubricProblem {
  readonly message: string;
  /** The row it names, from 0, if any. */
  readonly index?: number;
  /** `reload` brings the current version (409); `unlink` saves it as a new criterion (422). */
  readonly fix?: 'reload' | 'unlink';
}

/**
 * The weighted criteria of an open question with the course library (D24 T-R4) around them: load
 * a saved rubric or criterion into the question, save one row as a criterion, or save every row
 * as a rubric, a new one or a new version of the one it came from.
 *
 * Loading copies: the question never depends on the library, it only keeps where each copy came
 * from (`savedRubricRef`, `savedCriterionRef`). Saving a rubric again sends the saved id and
 * version of each criterion, so the back reuses it, versions it, or answers 409 when another
 * professor edited it meanwhile; the dialog then offers to bring the current version.
 */
@Component({
  selector: 'app-open-answer-criteria-library',
  imports: [
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericConfirmModal,
    GenericInput,
    GenericModal,
    GenericTextarea,
    OpenAnswerCriteriaEditorComponent,
    OverlayFocusDirective,
    SavedLibraryPickerComponent,
    TPipe,
  ],
  templateUrl: './open-answer-criteria-library.component.html',
  styleUrl: './open-answer-criteria-library.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OpenAnswerCriteriaLibraryComponent {
  private readonly library = inject(SavedLibraryService);
  private readonly i18n = inject(I18nPort);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly cohortId = routeCohortId();

  /** The weighted criteria of the question. */
  readonly criteria = model<OpenAnswerGradingCriterion[]>([]);
  /** The general instruction (`gradingInstructions`): a loaded rubric replaces it. */
  readonly generalInstructions = model('');
  /** The predefined rubric of llm-service the instruction was: a loaded rubric drops it. */
  readonly rubricRef = model<RubricRef | null>(null);
  /** The saved rubric the criteria were copied from, if any. */
  readonly savedRubricRef = model<RubricRef | null>(null);
  /** The field problems of the question's save, for the editor. */
  readonly errors = input<FieldErrors>({});

  private readonly editor = viewChild(OpenAnswerCriteriaEditorComponent);

  protected readonly maxName = MAX_SAVED_RUBRIC_NAME;
  protected readonly maxDescription = MAX_SAVED_RUBRIC_DESCRIPTION;

  /** Only a question of a course has a library to use. */
  readonly available = computed(() => this.cohortId() !== undefined);
  protected readonly full = computed(() => this.criteria().length >= MAX_CRITERIA);
  /** The saved criteria the question already has, so the same one is not added twice. */
  protected readonly takenIds = computed(() =>
    this.criteria().flatMap(each => (each.savedCriterionRef ? [each.savedCriterionRef.id] : [])),
  );

  protected readonly pickerOpen = signal(false);
  protected readonly pickerKind = signal<SavedLibraryKind>('rubric');

  /** The rubric waiting for the professor to confirm it replaces the current criteria. */
  protected readonly pendingRubric = signal<SavedRubric | null>(null);
  protected readonly replaceOpen = signal(false);

  protected readonly savingRow = signal<number | null>(null);
  /** Why saving one row failed, shown under the criteria. */
  protected readonly rowFailure = signal('');

  protected readonly saveOpen = signal(false);
  protected readonly saving = signal(false);
  protected readonly rubricName = signal('');
  protected readonly rubricDescription = signal('');
  /** The name of the rubric the criteria came from, once read; empty when unknown or gone. */
  protected readonly originName = signal('');
  /**
   * Updating overwrites the rubric the criteria came from, so it is offered only while the name is
   * still that rubric's: a different name means another rubric, which is saved as a new one.
   */
  protected readonly canUpdateOrigin = computed(
    () =>
      this.savedRubricRef() !== null &&
      this.originName() !== '' &&
      this.rubricName().trim() === this.originName(),
  );
  protected readonly rubricFieldErrors = signal<FieldErrors>({});
  protected readonly rubricProblems = signal<readonly RubricProblem[]>([]);

  /**
   * The professor asked to look in the library for a rubric or a loose criterion. The host calls it
   * for "Load a saved rubric", which lives in the "More options" of the criterion.
   * @param kind what to look for
   */
  openPicker(kind: SavedLibraryKind): void {
    this.pickerKind.set(kind);
    this.pickerOpen.set(true);
  }

  /** A rubric was picked: it goes straight in, unless it would replace what the professor wrote. */
  protected pickRubric(rubric: SavedRubric): void {
    if (this.criteria().length === 0 && this.generalInstructions().trim() === '') {
      this.applyRubric(rubric);
      return;
    }
    this.pendingRubric.set(rubric);
    this.replaceOpen.set(true);
  }

  protected confirmReplace(): void {
    const rubric = this.pendingRubric();
    this.pendingRubric.set(null);
    if (rubric) {
      this.applyRubric(rubric);
    }
  }

  private applyRubric(rubric: SavedRubric): void {
    const loaded = loadRubric(rubric);
    this.criteria.set(loaded.criteria);
    this.generalInstructions.set(loaded.gradingInstructions);
    // The instruction is no longer the predefined text of llm-service.
    this.rubricRef.set(null);
    this.savedRubricRef.set(loaded.savedRubricRef);
    this.toast.success(this.i18n.t(`${KEY}.loadedRubric`, { name: rubric.name }));
  }

  /** A loose criterion was picked: a new row with what is left of the weight. */
  protected pickCriterion(saved: SavedCriterion): void {
    if (this.takenIds().includes(saved.id)) {
      return;
    }
    const row = loadCriterion(saved, this.criteria());
    const editor = this.editor();
    if (editor) {
      editor.append(row);
    } else if (!this.full()) {
      this.criteria.set([...this.criteria(), row]);
    }
  }

  /**
   * Saves one row as a loose criterion of the library, or as a new version of the one it came
   * from. The row then points to what was saved.
   * @param index the row
   */
  protected saveRow(index: number): void {
    const cohortId = this.cohortId();
    const row = this.criteria()[index];
    if (!cohortId || !row || this.savingRow() !== null) {
      return;
    }
    const request = { key: row.key, name: row.name.trim(), description: row.description.trim() };
    const call: Observable<SavedCriterion> = row.savedCriterionRef
      ? this.library.updateCriterion(cohortId, row.savedCriterionRef.id, request)
      : this.library.createCriterion(cohortId, request);
    this.savingRow.set(index);
    this.rowFailure.set('');
    call.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: saved => {
        this.savingRow.set(null);
        this.criteria.set(
          this.criteria().map((each, i) =>
            i === index
              ? { ...each, savedCriterionRef: { id: saved.id, version: saved.version } }
              : each,
          ),
        );
        this.toast.success(this.i18n.t(`${KEY}.savedCriterion`, { name: saved.name }));
      },
      error: (error: unknown) => {
        this.savingRow.set(null);
        this.rowFailure.set(
          this.i18n.t(`${KEY}.criterionFailed`, {
            position: index + 1,
            reason: this.reasonOf(error),
          }),
        );
      },
    });
  }

  /** Opens the dialog that saves every row as a rubric; with an origin, it brings its name. */
  protected openSaveRubric(): void {
    this.rubricFieldErrors.set({});
    this.rubricProblems.set([]);
    this.rubricName.set('');
    this.rubricDescription.set('');
    this.originName.set('');
    this.saveOpen.set(true);
    const cohortId = this.cohortId();
    const origin = this.savedRubricRef();
    if (cohortId && origin) {
      this.library
        .getRubric(cohortId, origin.id)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: rubric => {
            this.originName.set(rubric.name.trim());
            // Only when the professor has not started typing.
            if (this.rubricName() === '') {
              this.rubricName.set(rubric.name);
              this.rubricDescription.set(rubric.description ?? '');
            }
          },
          // A rubric gone from the library is still saved as a new one.
          error: () => undefined,
        });
    }
  }

  /**
   * Saves the criteria of the question as a rubric of the library.
   * @param mode `update` makes a new version of the rubric they came from; `create` a new one
   */
  protected saveRubric(mode: 'create' | 'update'): void {
    const cohortId = this.cohortId();
    const origin = this.savedRubricRef();
    if (!cohortId || this.saving() || (mode === 'update' && !this.canUpdateOrigin())) {
      return;
    }
    const request = rubricRequest(
      { name: this.rubricName(), description: this.rubricDescription() },
      this.criteria(),
      this.generalInstructions(),
    );
    const call =
      mode === 'update' && origin
        ? this.library.updateRubric(cohortId, origin.id, request)
        : this.library.createRubric(cohortId, request);
    this.saving.set(true);
    this.rubricFieldErrors.set({});
    this.rubricProblems.set([]);
    call.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: rubric => {
        this.saving.set(false);
        this.criteria.set(withSavedRefs(this.criteria(), rubric));
        this.savedRubricRef.set({ id: rubric.id, version: rubric.version });
        this.saveOpen.set(false);
        this.toast.success(
          this.i18n.t(mode === 'update' ? `${KEY}.updatedRubric` : `${KEY}.savedRubric`, {
            name: rubric.name,
            version: rubric.version,
          }),
        );
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.showRubricFailure(error);
      },
    });
  }

  /**
   * Applies the fix of one problem: brings the current version of a criterion another professor
   * edited (409), or unlinks one gone from the library so it is saved as new (422).
   */
  protected fix(problem: RubricProblem): void {
    const index = problem.index;
    if (index === undefined) {
      return;
    }
    if (problem.fix === 'unlink') {
      this.criteria.set(unlinkCriteria(this.criteria(), new Set([index])));
      this.dropProblem(problem);
      return;
    }
    const cohortId = this.cohortId();
    const ref = this.criteria()[index]?.savedCriterionRef;
    if (problem.fix !== 'reload' || !cohortId || !ref) {
      return;
    }
    this.library
      .getCriterion(cohortId, ref.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: saved => {
          this.criteria.set(refreshCriterion(this.criteria(), index, saved));
          this.dropProblem(problem);
        },
        error: (error: unknown) =>
          this.rubricProblems.set([
            ...this.rubricProblems().filter(each => each !== problem),
            { message: this.reasonOf(error), index },
          ]),
      });
  }

  private dropProblem(problem: RubricProblem): void {
    this.rubricProblems.set(this.rubricProblems().filter(each => each !== problem));
  }

  /** Sorts the problems of a failed rubric save: its own fields, each row, and the rest. */
  private showRubricFailure(error: unknown): void {
    const status = httpStatusOf(error);
    if (status === 404 || status === 403) {
      this.rubricProblems.set([{ message: this.reasonOf(error) }]);
      return;
    }
    const parsed = parseBackendError(this.i18n, error);
    const fixes = new Map(
      libraryCriterionProblems(error).map(each => [
        each.index,
        each.code === 'library.criterion.version_stale'
          ? ('reload' as const)
          : each.code === 'library.criterion.version_required'
            ? undefined
            : ('unlink' as const),
      ]),
    );
    const own: FieldErrors = {};
    const problems: RubricProblem[] = [];
    for (const [field, message] of Object.entries(parsed.fieldErrors)) {
      const row = ROW_FIELD.exec(field);
      if (field === 'name' || field === 'description') {
        own[field] = message;
      } else if (row) {
        const index = Number(row[1]);
        const fix = fixes.get(index);
        problems.push({
          message: this.i18n.t(`${KEY}.rowProblem`, { position: index + 1, reason: message }),
          index,
          ...(fix ? { fix } : {}),
        });
      } else {
        problems.push({ message });
      }
    }
    if (parsed.generalError) {
      problems.push({ message: parsed.generalError });
    }
    this.rubricFieldErrors.set(own);
    this.rubricProblems.set(
      problems.length || Object.keys(own).length
        ? problems
        : [{ message: this.i18n.t(`${KEY}.rubricFailed`) }],
    );
  }

  /** A short reason for a failed library call: permissions first, then what the back said. */
  private reasonOf(error: unknown): string {
    const status = httpStatusOf(error);
    if (status === 404) {
      return this.i18n.t(
        isLibraryRouteMissing(error) ? `${KEY}.unavailable` : `${KEY}.notProfessor`,
      );
    }
    if (status === 403) {
      return this.i18n.t(`${KEY}.noWrite`);
    }
    const parsed = parseBackendError(this.i18n, error);
    return (
      [...Object.values(parsed.fieldErrors), parsed.generalError].filter(Boolean).join('; ') ||
      this.i18n.t(`${KEY}.rubricFailed`)
    );
  }

  protected fixLabel(problem: RubricProblem): string {
    const position = (problem.index ?? 0) + 1;
    return this.i18n.t(problem.fix === 'reload' ? `${KEY}.reload` : `${KEY}.unlink`, { position });
  }
}
