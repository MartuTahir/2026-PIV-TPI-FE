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
import { Router } from '@angular/router';
import { Observable } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericConfirmModal,
  GenericContentCard,
  GenericDisclosure,
  GenericEmptyState,
  GenericInput,
  GenericMenuItem,
  GenericPagination,
  GenericSkeleton,
  GenericSubtitle,
  GenericTitle,
  GenericViewToggle,
  ViewMode,
} from '@2026-p4-fe/ui';

import { AnnouncePaginationDirective } from '../../../../../../core/a11y/pagination-announcer.directive';
import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { PermissionsService } from '../../../../../../core/services/permissions.service';
import { HelpHintComponent } from '../../../../../../core/ui/help-hint/help-hint.component';
import {
  failureAnswer,
  GoldenSetVersion,
  VersionState,
} from '../../../../../course-calibration/data-access/calibration.models';
import { InstitutionalGoldenSetsService } from '../../data-access/institutional-golden-sets.service';
import { describeGoldenSetFailure } from '../../golden-set-failure';
import { GOLDEN_SET_CASES_HELP_TOPICS } from '../../help-topics';

/** Where the institutional golden set lives in the Backoffice, under the "Calibración" tab. */
export const GOLDEN_SET_CASES_PATH = '/admin/llm/golden-set/cases';

const VIEW_KEY = 'tpi.view.admin.goldenSetCases';
/** Versions per page: cards are taller than rows (Backoffice lists, standards §0.3). */
const CARDS_PAGE_SIZE = 6;
const LIST_PAGE_SIZE = 8;
/** Longest golden set name the backend keeps. */
export const GOLDEN_SET_NAME_MAX = 160;

const NEXT_VERSION = 'next-version';
const EDIT = 'edit';
const DELETE_DRAFT = 'delete-draft';

/**
 * @param state the state of a golden set version
 * @returns the badge tone that goes with its state text, the same in the list and the editor
 */
export function versionTone(state: VersionState): 'success' | 'secondary' | 'neutral' {
  return state === 'PUBLISHED' ? 'success' : state === 'DRAFT' ? 'secondary' : 'neutral';
}

function savedView(): ViewMode {
  try {
    return localStorage.getItem(VIEW_KEY) === 'list' ? 'list' : 'cards';
  } catch {
    return 'cards';
  }
}

/**
 * Institutional golden set (S12, `/admin/llm/golden-set/cases`): every version, drafts included.
 * It is the golden set the institutional calibration profile calibrates with and the one every
 * course can copy as its base. Opening a version goes to its editor; a published version is never
 * edited, the admin creates the next one. A draft no calibration used can be deleted.
 *
 * Default view: cards (few, wide items); the choice is remembered per browser.
 */
@Component({
  selector: 'app-golden-set-cases-page',
  imports: [
    AnnouncePaginationDirective,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericConfirmModal,
    GenericContentCard,
    GenericDisclosure,
    GenericEmptyState,
    GenericInput,
    GenericPagination,
    GenericSkeleton,
    GenericSubtitle,
    GenericTitle,
    GenericViewToggle,
    HelpHintComponent,
    TPipe,
  ],
  templateUrl: './golden-set-cases-page.component.html',
  styleUrl: './golden-set-cases-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GoldenSetCasesPageComponent {
  private readonly service = inject(InstitutionalGoldenSetsService);
  private readonly permissions = inject(PermissionsService);

  readonly canManage = computed(() => this.permissions.can('manageInstitutionalGoldenSet'));
  private readonly i18n = inject(I18nPort);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly help = GOLDEN_SET_CASES_HELP_TOPICS;

  readonly goldenSets = this.service.goldenSetsResource();
  readonly nameMax = GOLDEN_SET_NAME_MAX;

  /** Families together (by id, so two with the same name do not mix), newest version first. */
  readonly items = computed<GoldenSetVersion[]>(() =>
    [...(this.goldenSets.value()?.items ?? [])].sort(
      (a, b) =>
        a.name.localeCompare(b.name) ||
        a.family_id.localeCompare(b.family_id) ||
        b.version - a.version,
    ),
  );
  readonly total = computed(() => this.items().length);

  readonly mode = signal<ViewMode>(savedView());
  readonly pageSize = computed(() => (this.mode() === 'cards' ? CARDS_PAGE_SIZE : LIST_PAGE_SIZE));
  /** Keeps the first visible version on screen when the view changes, clamped to the last page. */
  readonly page = linkedSignal<{ total: number; size: number }, number>({
    source: () => ({ total: this.total(), size: this.pageSize() }),
    computation: ({ total, size }, previous) => {
      const firstVisible = previous ? previous.value * previous.source.size : 0;
      return Math.min(Math.floor(firstVisible / size), Math.max(0, Math.ceil(total / size) - 1));
    },
  });
  readonly visible = computed(() =>
    this.items().slice(this.page() * this.pageSize(), (this.page() + 1) * this.pageSize()),
  );

  readonly name = signal('');
  readonly nameError = signal('');
  readonly createOpen = linkedSignal(() => {
    this.canManage();
    return false;
  });
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  /** The draft the admin was asked to confirm deleting; null closes the dialog. */
  readonly deleting = linkedSignal<GoldenSetVersion | null>(() => {
    this.canManage();
    return null;
  });
  readonly deleteOpen = computed(() => this.deleting() !== null);

  /** @param mode cards or list, remembered for this screen */
  setMode(mode: ViewMode): void {
    this.mode.set(mode);
    try {
      localStorage.setItem(VIEW_KEY, mode);
    } catch {
      // The preference is a convenience: without storage the default view is used.
    }
  }

  setName(value: string): void {
    this.name.set(value);
    this.nameError.set('');
  }

  /** @param version a golden set version @returns the link to its editor */
  hrefOf(version: GoldenSetVersion): string {
    return `${GOLDEN_SET_CASES_PATH}/${encodeURIComponent(version.id)}`;
  }

  /** @param version a golden set version @returns "Versión N · M casos" */
  subtitleOf(version: GoldenSetVersion): string {
    return this.i18n.t('admin.goldenSetCases.subtitleOf', {
      version: version.version,
      count: version.cases?.length ?? 0,
    });
  }

  /** @param version a golden set version @returns the ⋮ entries it allows */
  actionsOf(version: GoldenSetVersion): GenericMenuItem[] {
    if (!this.canManage()) return [];
    if (version.state === 'PUBLISHED') {
      return [{ id: NEXT_VERSION, label: this.i18n.t('admin.goldenSetCases.nextVersion') }];
    }
    if (version.state === 'DRAFT') {
      return [
        { id: EDIT, label: this.i18n.t('admin.goldenSetCases.edit') },
        { id: DELETE_DRAFT, label: this.i18n.t('admin.goldenSetCases.deleteDraft'), danger: true },
      ];
    }
    return [];
  }

  /** @param version a golden set version @returns the badge tone that goes with its state text */
  toneOf(version: GoldenSetVersion): 'success' | 'secondary' | 'neutral' {
    return versionTone(version.state);
  }

  /** A plain click opens the editor in the app; modified clicks open a new tab. */
  open(event: MouseEvent, version: GoldenSetVersion): void {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) {
      return;
    }
    event.preventDefault();
    void this.router.navigateByUrl(this.hrefOf(version));
  }

  onAction(version: GoldenSetVersion, item: GenericMenuItem): void {
    if (!this.canManage()) return;
    if (item.id === EDIT) {
      void this.router.navigateByUrl(this.hrefOf(version));
    } else if (item.id === NEXT_VERSION) {
      // The service does not stop two drafts of the same family: open the one that already
      // exists instead of asking for another.
      const draft = this.draftOf(version);
      if (draft) {
        void this.router.navigateByUrl(this.hrefOf(draft));
        return;
      }
      this.run(this.service.nextVersion(version.id), 'admin.goldenSetCases.errors.nextConflict');
    } else if (item.id === DELETE_DRAFT) {
      this.error.set(null);
      this.deleting.set(version);
    }
  }

  cancelDelete(): void {
    this.deleting.set(null);
  }

  /** Deletes the draft the dialog asked about; the list refreshes without it. */
  confirmDelete(): void {
    const target = this.deleting();
    if (!this.canManage() || !target || this.busy()) {
      return;
    }
    this.busy.set(true);
    this.service
      .deleteDraft(target.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.deleting.set(null);
          this.goldenSets.reload();
        },
        error: (failure: unknown) => {
          this.busy.set(false);
          this.deleting.set(null);
          this.error.set(
            describeGoldenSetFailure(
              failure,
              this.i18n,
              'admin.goldenSetCases.errors.deleteConflict',
            ),
          );
        },
      });
  }

  /** Creates an empty draft and opens it to load its cases. */
  create(): void {
    if (!this.canManage() || this.busy()) return;
    const name = this.name().trim();
    if (!name) {
      this.nameError.set(this.i18n.t('admin.goldenSetCases.create.required'));
      return;
    }
    // The name is unique among the institutional golden sets (409): it is the field that is wrong.
    this.run(this.service.create(name), () =>
      this.nameError.set(this.i18n.t('admin.goldenSetCases.create.duplicate')),
    );
  }

  /**
   * @param request the write that creates a version
   * @param conflict what a 409 means for it: its own message, or what to do instead of a message
   */
  private run(request: Observable<GoldenSetVersion>, conflict?: string | (() => void)): void {
    if (this.busy()) {
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: created => {
        this.busy.set(false);
        void this.router.navigateByUrl(this.hrefOf(created));
      },
      error: (failure: unknown) => {
        this.busy.set(false);
        if (typeof conflict === 'function' && failureAnswer(failure)?.status === 409) {
          conflict();
          return;
        }
        this.error.set(
          describeGoldenSetFailure(
            failure,
            this.i18n,
            typeof conflict === 'string' ? conflict : undefined,
          ),
        );
      },
    });
  }

  /**
   * @param version a version @returns the draft of its family, when it already has one
   *
   * llm-service does not reject a second draft of the same family, so the page opens the existing
   * one instead of creating a duplicate.
   */
  private draftOf(version: GoldenSetVersion): GoldenSetVersion | undefined {
    return this.items().find(
      item => item.family_id === version.family_id && item.state === 'DRAFT',
    );
  }
}
