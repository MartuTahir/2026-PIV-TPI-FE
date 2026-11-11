import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  model,
  output,
  signal,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Observable } from 'rxjs';

import {
  GenericButtonStyle,
  GenericCallout,
  GenericEmptyState,
  GenericModal,
  GenericPagination,
  GenericSearchField,
  GenericSkeleton,
} from '@2026-p4-fe/ui';

import { AnnouncePaginationDirective } from '../../../../../core/a11y/pagination-announcer.directive';
import { OverlayFocusDirective } from '../../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../../core/i18n';
import { PAGE_SIZE, PAGE_SIZE_OPTIONS, persistedPageSize } from '../../../../../core/pagination';
import { httpStatusOf } from '../../../../../core/models/problem-details.model';
import {
  SavedCriterion,
  SavedLibraryKind,
  SavedLibraryPage,
  SavedRubric,
} from '../../data-access/saved-library.models';
import {
  SavedLibraryService,
  isLibraryRouteMissing,
} from '../../data-access/saved-library.service';

/** Results per page: enough to pick from without scrolling the dialog much. */
/** How long the search waits after the last key, so it does not ask on every letter. */
const SEARCH_DELAY_MS = 300;

type LibraryEntry = SavedCriterion | SavedRubric;

/** Whether an entry of the library is a rubric (it has criteria) or a loose criterion. */
const isRubric = (entry: LibraryEntry): entry is SavedRubric => 'criteria' in entry;

/**
 * The search of the course library (D24 T-R4), in a dialog: the professor looks for a saved
 * criterion or rubric by name and picks one. Picking only says which: the caller copies it into
 * the question. A 404 means the person is not a professor of the course.
 */
@Component({
  selector: 'app-saved-library-picker',
  imports: [
    AnnouncePaginationDirective,
    GenericButtonStyle,
    GenericCallout,
    GenericEmptyState,
    GenericModal,
    GenericPagination,
    GenericSearchField,
    GenericSkeleton,
    OverlayFocusDirective,
    TPipe,
  ],
  templateUrl: './saved-library-picker.component.html',
  styleUrl: './saved-library-picker.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SavedLibraryPickerComponent {
  private readonly library = inject(SavedLibraryService);
  private readonly i18n = inject(I18nPort);

  /** Whether the dialog is open. */
  readonly open = model(false);
  /** Which search: loose criteria or whole rubrics. */
  readonly kind = input.required<SavedLibraryKind>();
  /** The course whose library it searches. */
  readonly cohortId = input.required<string>();
  /** Saved criteria the question already has: they show but cannot be picked again. */
  readonly takenIds = input<readonly string[]>([]);

  /** A loose criterion was picked. */
  readonly pickedCriterion = output<SavedCriterion>();
  /** A rubric was picked. */
  readonly pickedRubric = output<SavedRubric>();

  protected readonly pageSize = persistedPageSize(PAGE_SIZE.list);
  protected readonly pageSizeOptions = PAGE_SIZE_OPTIONS.list;

  /** What the search box holds; the search follows it after a short pause. */
  protected readonly typed = signal('');
  private readonly query = signal('');
  protected readonly page = signal(0);
  private timer: ReturnType<typeof setTimeout> | undefined;

  /** A new page size always restarts from the first page. */
  protected onPageSizeChange(size: number): void {
    this.pageSize.set(size);
    this.page.set(0);
  }

  protected readonly results = rxResource({
    // Nothing is asked while the dialog is closed or outside a course.
    params: () =>
      this.open() && this.cohortId()
        ? {
            kind: this.kind(),
            cohortId: this.cohortId(),
            q: this.query(),
            page: this.page(),
            size: this.pageSize(),
          }
        : undefined,
    stream: ({ params }): Observable<SavedLibraryPage<LibraryEntry>> => {
      const search = { q: params.q, page: params.page, size: params.size };
      return params.kind === 'rubric'
        ? this.library.searchRubrics(params.cohortId, search)
        : this.library.searchCriteria(params.cohortId, search);
    },
  });

  protected readonly entries = computed(
    (): readonly LibraryEntry[] => this.results.value()?.content ?? [],
  );
  protected readonly total = computed(() => this.results.value()?.totalElements ?? 0);

  /** The message of a failed search: not a professor of the course (404), or any other failure. */
  protected readonly failure = computed((): string => {
    const error = this.results.error();
    if (!error) {
      return '';
    }
    if (httpStatusOf(error) !== 404) {
      return this.i18n.t('theoretical.rubric.library.searchFailed');
    }
    return this.i18n.t(
      isLibraryRouteMissing(error)
        ? 'theoretical.rubric.library.unavailable'
        : 'theoretical.rubric.library.notProfessor',
    );
  });

  protected readonly title = computed(() =>
    this.i18n.t(
      this.kind() === 'rubric'
        ? 'theoretical.rubric.library.pickRubricTitle'
        : 'theoretical.rubric.library.pickCriterionTitle',
    ),
  );

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }

  /** The professor typed in the search box: it searches from the first page after a pause. */
  protected search(text: string): void {
    this.typed.set(text);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.page.set(0);
      this.query.set(text);
    }, SEARCH_DELAY_MS);
  }

  /** Whether a loose criterion is already in the question (any version of it). */
  protected taken(entry: LibraryEntry): boolean {
    return !isRubric(entry) && this.takenIds().includes(entry.id);
  }

  protected pick(entry: LibraryEntry): void {
    if (this.taken(entry)) {
      return;
    }
    if (isRubric(entry)) {
      this.pickedRubric.emit(entry);
    } else {
      this.pickedCriterion.emit(entry);
    }
    this.open.set(false);
  }

  protected rubricOf(entry: LibraryEntry): SavedRubric | null {
    return isRubric(entry) ? entry : null;
  }

  protected retry(): void {
    this.results.reload();
  }

  /** Clears the search, so the next opening starts from the whole library. */
  protected reset(): void {
    clearTimeout(this.timer);
    this.typed.set('');
    this.query.set('');
    this.page.set(0);
  }
}
