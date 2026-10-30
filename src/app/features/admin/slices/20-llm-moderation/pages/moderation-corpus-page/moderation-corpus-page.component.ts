import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { ActivatedRoute } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericEmptyState,
  GenericIcon,
  GenericPagination,
  GenericSearchField,
  GenericSegmented,
  GenericSegmentedOption,
  GenericSelect,
  GenericSelectOption,
  GenericSkeleton,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
  GenericTitle,
  GenericViewToggle,
  Tone,
  ViewMode,
} from '@2026-p4-fe/ui';

import { AnnouncePaginationDirective } from '../../../../../../core/a11y/pagination-announcer.directive';
import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { PermissionsService } from '../../../../../../core/services/permissions.service';
import { ExportService } from '../../../../../../core/services/export.service';
import { ToastService } from '../../../../../../core/services/toast.service';
import { ModerationAdminService } from '../../data-access/moderation-admin.service';
import { errorText } from '../../data-access/moderation-errors';
import {
  categoryLabel,
  datasetLabel,
  severityLabel,
  severityTone,
} from '../../data-access/moderation-labels';
import {
  CaseDraft,
  CaseSuggestion,
  CorpusCase,
  CorpusDataset,
  CorpusFilter,
  CORPUS_LIMITS,
  Severity,
} from '../../data-access/moderation.models';
import {
  CaseDrawerMode,
  CorpusCaseDrawerComponent,
} from '../../ui/corpus-case-drawer/corpus-case-drawer.component';
import { CorpusCaseCardComponent } from '../../ui/corpus-case-card/corpus-case-card.component';
import {
  ReasonAnswer,
  ReasonDialogComponent,
} from '../../ui/reason-dialog/reason-dialog.component';

const L = 'admin.moderation.corpus';
const VIEW_KEY = 'tpi.view.admin.moderationCorpus';
/** Backoffice lists (AGENTS.md): about 6 cards or 8 rows per page. */
const PAGE_SIZE: Record<ViewMode, number> = { cards: 6, list: 8 };
const SEARCH_DEBOUNCE_MS = 250;

type Overlay =
  | {
      readonly kind: 'drawer';
      readonly mode: CaseDrawerMode;
      readonly corpusCase: CorpusCase | null;
    }
  | { readonly kind: 'delete'; readonly corpusCase: CorpusCase };

/**
 * Backoffice → Moderación → Corpus (ADMIN): the labeled examples the moderator is calibrated with
 * (calibration set, editable) and examined against (golden set, read-only here). The admin
 * searches, filters, reads a case in its conversation, and adds, edits or deletes calibration
 * cases with a reason that the corpus audit keeps. Every change bumps the corpus version and
 * leaves the stored provider answers of the edited case to be completed again.
 *
 * Default view: list (dense admin data), remembered per browser.
 */
@Component({
  selector: 'app-moderation-corpus-page',
  imports: [
    AnnouncePaginationDirective,
    CorpusCaseCardComponent,
    CorpusCaseDrawerComponent,
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericEmptyState,
    GenericIcon,
    GenericPagination,
    GenericSearchField,
    GenericSegmented,
    GenericSelect,
    GenericSkeleton,
    GenericTable,
    GenericTableCell,
    GenericTitle,
    GenericViewToggle,
    ReasonDialogComponent,
    TPipe,
  ],
  templateUrl: './moderation-corpus-page.component.html',
  styleUrl: './moderation-corpus-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ModerationCorpusPageComponent {
  private readonly api = inject(ModerationAdminService);
  private readonly i18n = inject(I18nPort);
  private readonly toast = inject(ToastService);
  private readonly exporter = inject(ExportService);
  private readonly permissions = inject(PermissionsService);

  readonly canEdit = computed(() => this.permissions.can('manageAiModeration'));

  readonly mode = signal<ViewMode>(readView());
  private readonly query0 = inject(ActivatedRoute).snapshot.queryParamMap;
  /** `?dataset=GOLDEN` opens the list on that set (the Golden tab links here). */
  readonly dataset = signal<'' | CorpusDataset>(datasetParam(this.query0.get('dataset')));
  readonly category = signal('');
  readonly severity = signal<'' | Severity>('');
  readonly page = signal(0);
  readonly pageSize = computed(() => PAGE_SIZE[this.mode()]);

  /** What the admin is typing, and the debounced copy the suggestions read. */
  readonly searchInput = signal('');
  private readonly query = signal('');
  private searchTimer: ReturnType<typeof setTimeout> | null = null;

  readonly overlay = signal<Overlay | null>(null);
  readonly busy = signal(false);
  readonly actionError = signal<string | null>(null);
  readonly exporting = signal<CorpusDataset | null>(null);

  readonly filter = computed<CorpusFilter>(() => ({
    dataset: this.dataset() || null,
    category: this.category() || null,
    severity: this.severity() || null,
  }));

  readonly categories = this.api.categoriesResource();
  readonly cases = this.api.casesResource(() => ({
    filter: this.filter(),
    page: this.page(),
    size: this.pageSize(),
  }));
  readonly suggestions = this.api.suggestionsResource(() => this.query());

  readonly items = computed(() => this.cases.value()?.items ?? []);
  readonly total = computed(() => this.cases.value()?.total ?? 0);
  readonly corpusVersion = computed(() => this.cases.value()?.corpusVersion ?? null);
  readonly filtered = computed(() => !!(this.dataset() || this.category() || this.severity()));

  readonly searchTooShort = computed(() => {
    const letters = this.searchInput().replace(/[^\p{L}\p{N}]/gu, '').length;
    return letters > 0 && letters < CORPUS_LIMITS.searchMin;
  });

  readonly datasetOptions = computed<GenericSegmentedOption[]>(() => [
    { value: '', label: this.i18n.t(`${L}.filters.allSets`) },
    { value: 'CALIBRATION', label: datasetLabel(this.i18n, 'CALIBRATION') },
    { value: 'GOLDEN', label: datasetLabel(this.i18n, 'GOLDEN') },
  ]);

  readonly categoryOptions = computed<GenericSelectOption[]>(() => [
    { value: '', label: this.i18n.t(`${L}.filters.allCategories`) },
    ...this.categories.value().map(item => ({
      value: item.category,
      label: categoryLabel(this.i18n, item.category),
    })),
  ]);

  readonly severityOptions = computed<GenericSelectOption[]>(() => [
    { value: '', label: this.i18n.t(`${L}.filters.allSeverities`) },
    ...(['HIGH', 'MEDIUM', 'LOW'] as const).map(value => ({
      value,
      label: severityLabel(this.i18n, value),
    })),
  ]);

  readonly columns = computed<GenericTableColumn[]>(() => [
    { key: 'ref', header: this.i18n.t(`${L}.columns.ref`), width: '6rem' },
    { key: 'candidate', header: this.i18n.t(`${L}.columns.candidate`), minWidth: '16rem' },
    { key: 'category', header: this.i18n.t(`${L}.columns.category`) },
    { key: 'severity', header: this.i18n.t(`${L}.columns.severity`) },
    { key: 'dataset', header: this.i18n.t(`${L}.columns.dataset`), priority: 'secondary' },
  ]);

  readonly rows = computed<GenericTableRow[]>(() =>
    this.items().map(item => ({
      id: item.id,
      ref: item.caseRef,
      candidate: item.candidate,
      contextCount: item.context.length,
      category: categoryLabel(this.i18n, item.category),
      severity: item.expectedSeverity,
      blocks: item.expectedBlock,
      doubtful: item.doubtful,
      dataset: item.dataset,
    })),
  );

  readonly categoriesForForm = computed(() => this.categories.value());

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      if (this.searchTimer) clearTimeout(this.searchTimer);
    });
    // `?ref=g-032`: the exam of a policy version links each failed case here.
    const ref = this.query0.get('ref');
    const dataset = this.dataset();
    if (ref && dataset) this.openRef(dataset, ref);
  }

  private openRef(dataset: CorpusDataset, ref: string): void {
    this.api.findCaseByRef(dataset, ref).subscribe({
      next: found => {
        if (found) this.openCase(found);
        else this.toast.warning(this.i18n.t(`${L}.toast.caseGone`, { ref }));
      },
      error: (error: unknown) =>
        this.toast.error(this.i18n.t(`${L}.toast.openFailed`), errorText(this.i18n, error)),
    });
  }

  setMode(mode: ViewMode): void {
    this.mode.set(mode);
    this.page.set(0);
    writeView(mode);
  }

  setDataset(value: string): void {
    this.dataset.set(datasetParam(value));
    this.page.set(0);
  }

  setCategory(value: string): void {
    this.category.set(value);
    this.page.set(0);
  }

  setSeverity(value: string): void {
    this.severity.set(value === 'LOW' || value === 'MEDIUM' || value === 'HIGH' ? value : '');
    this.page.set(0);
  }

  clearFilters(): void {
    this.dataset.set('');
    this.category.set('');
    this.severity.set('');
    this.page.set(0);
  }

  onSearch(value: string): void {
    this.searchInput.set(value);
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.query.set(value), SEARCH_DEBOUNCE_MS);
  }

  clearSearch(): void {
    this.onSearch('');
    this.query.set('');
  }

  /** A suggested category filters the list by it. */
  pickCategory(category: string): void {
    this.setCategory(category);
    this.clearSearch();
  }

  /** A suggested case filters the list by its set and category and opens it. */
  pickCase(suggestion: CaseSuggestion): void {
    this.dataset.set(suggestion.dataset);
    this.category.set(suggestion.category);
    this.page.set(0);
    this.clearSearch();
    this.api.findCase(suggestion).subscribe({
      next: found => {
        if (found) this.openCase(found);
        else this.toast.warning(this.i18n.t(`${L}.toast.caseGone`, { ref: suggestion.caseRef }));
      },
      error: (error: unknown) =>
        this.toast.error(this.i18n.t(`${L}.toast.openFailed`), errorText(this.i18n, error)),
    });
  }

  suggestionCategory(category: string): string {
    return categoryLabel(this.i18n, category);
  }

  datasetText(value: unknown): string {
    return datasetLabel(this.i18n, value as CorpusDataset);
  }

  severityText(value: unknown): string {
    return severityLabel(this.i18n, value as Severity);
  }

  severityToneOf(value: unknown): Tone {
    return severityTone(value as Severity);
  }

  openCreate(): void {
    this.actionError.set(null);
    this.overlay.set({ kind: 'drawer', mode: 'create', corpusCase: null });
  }

  openCase(corpusCase: CorpusCase): void {
    this.actionError.set(null);
    this.overlay.set({ kind: 'drawer', mode: 'view', corpusCase });
  }

  openRow(row: GenericTableRow): void {
    const found = this.items().find(item => item.id === row['id']);
    if (found) this.openCase(found);
  }

  edit(corpusCase: CorpusCase): void {
    this.actionError.set(null);
    this.overlay.set({ kind: 'drawer', mode: 'edit', corpusCase });
  }

  askDelete(corpusCase: CorpusCase): void {
    this.actionError.set(null);
    this.overlay.set({ kind: 'delete', corpusCase });
  }

  closeOverlay(): void {
    if (this.busy()) return;
    this.overlay.set(null);
    this.actionError.set(null);
  }

  save(mode: CaseDrawerMode, before: CorpusCase | null, draft: CaseDraft): void {
    const category = this.categories.value().find(item => item.category === draft.category);
    if (!category || this.busy()) return;
    const call =
      mode === 'edit' && before
        ? this.api.updateCase(before, draft, category.severity)
        : this.api.createCase(draft, category.severity);
    if (!call) {
      this.toast.info(this.i18n.t(`${L}.toast.noChanges`));
      this.overlay.set(null);
      return;
    }
    this.busy.set(true);
    this.actionError.set(null);
    call.subscribe({
      next: written => {
        this.busy.set(false);
        this.overlay.set(null);
        this.toast.success(
          this.i18n.t(`${L}.toast.saved`, {
            ref: written.corpusCase.caseRef,
            version: written.corpusVersion,
          }),
          this.i18n.t(mode === 'edit' ? `${L}.toast.savedDetail` : `${L}.toast.createdDetail`),
        );
        this.cases.reload();
        this.categories.reload();
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.actionError.set(errorText(this.i18n, error));
      },
    });
  }

  confirmDelete(corpusCase: CorpusCase, answer: ReasonAnswer): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.actionError.set(null);
    this.api.deleteCase(corpusCase.id, answer.reason).subscribe({
      next: written => {
        this.busy.set(false);
        this.overlay.set(null);
        this.toast.success(
          this.i18n.t(`${L}.toast.deleted`, {
            ref: written.corpusCase.caseRef,
            version: written.corpusVersion,
          }),
        );
        if (this.items().length === 1 && this.page() > 0) this.page.update(page => page - 1);
        this.cases.reload();
        this.categories.reload();
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.actionError.set(errorText(this.i18n, error));
      },
    });
  }

  export(dataset: CorpusDataset): void {
    if (this.exporting()) return;
    this.exporting.set(dataset);
    this.api.exportCorpus(dataset).subscribe({
      next: blob => {
        this.exporting.set(null);
        this.exporter.saveBlob(blob, `${dataset.toLowerCase()}.jsonl`);
      },
      error: (error: unknown) => {
        this.exporting.set(null);
        this.toast.error(this.i18n.t(`${L}.toast.exportFailed`), errorText(this.i18n, error));
      },
    });
  }

  deleteMessage(corpusCase: CorpusCase): string {
    return this.i18n.t(`${L}.delete.message`, {
      ref: corpusCase.caseRef,
      category: categoryLabel(this.i18n, corpusCase.category),
    });
  }
}

function datasetParam(value: string | null): '' | CorpusDataset {
  return value === 'CALIBRATION' || value === 'GOLDEN' ? value : '';
}

function readView(): ViewMode {
  try {
    return localStorage.getItem(VIEW_KEY) === 'cards' ? 'cards' : 'list';
  } catch {
    return 'list';
  }
}

function writeView(mode: ViewMode): void {
  try {
    localStorage.setItem(VIEW_KEY, mode);
  } catch {
    // A blocked storage only loses the preference.
  }
}
