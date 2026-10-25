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
  GenericTitle,
  GenericViewToggle,
  ViewMode,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';
import {
  failureAnswer,
  RubricVersion,
} from '../../../../../course-calibration/data-access/calibration.models';
import { RubricTemplatesService } from '../../data-access/rubric-templates.service';
import { AnnouncePaginationDirective } from '../../../../../../core/a11y/pagination-announcer.directive';

/** Where the templates live in the Backoffice, next to the institutional calibration. */
export const RUBRIC_TEMPLATES_PATH = '/admin/llm/golden-set/rubric-templates';

const VIEW_KEY = 'tpi.view.admin.rubricTemplates';
/** Templates per page: cards are taller than rows. */
const CARDS_PAGE_SIZE = 6;
const LIST_PAGE_SIZE = 8;
/** Longest template name the backend keeps. */
export const TEMPLATE_NAME_MAX = 160;

const NEXT_VERSION = 'next-version';
const EDIT = 'edit';
const DELETE_DRAFT = 'delete-draft';

function savedView(): ViewMode {
  try {
    return localStorage.getItem(VIEW_KEY) === 'list' ? 'list' : 'cards';
  } catch {
    return 'cards';
  }
}

/**
 * Institutional rubric templates (S21, `/admin/llm/golden-set/rubric-templates`): every version,
 * drafts included, and how to start a new one. A course rubric starts from a published template.
 * Opening a version goes to its editor; a published version is never edited, the admin creates
 * the next one. llm-service has no DELETE: published versions are kept for audit.
 *
 * Default view: cards (few, wide items); the choice is remembered per browser.
 */
@Component({
  selector: 'app-rubric-templates-page',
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
    GenericTitle,
    GenericViewToggle,
    TPipe,
  ],
  templateUrl: './rubric-templates-page.component.html',
  styleUrl: './rubric-templates-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RubricTemplatesPageComponent {
  private readonly service = inject(RubricTemplatesService);
  private readonly i18n = inject(I18nPort);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly templates = this.service.templatesResource();
  readonly nameMax = TEMPLATE_NAME_MAX;

  /** Families together, newest version first. */
  readonly items = computed<RubricVersion[]>(() =>
    [...(this.templates.value()?.items ?? [])].sort(
      (a, b) => a.name.localeCompare(b.name) || b.version - a.version,
    ),
  );
  readonly total = computed(() => this.items().length);

  readonly mode = signal<ViewMode>(savedView());
  readonly pageSize = computed(() => (this.mode() === 'cards' ? CARDS_PAGE_SIZE : LIST_PAGE_SIZE));
  /** Keeps the first visible template on screen when the view changes, clamped to the last page. */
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
  readonly createOpen = signal(false);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  /** The draft the admin was asked to confirm deleting; null closes the dialog. */
  readonly deleting = signal<RubricVersion | null>(null);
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

  /** @param template a version @returns the link to its editor */
  hrefOf(template: RubricVersion): string {
    return `${RUBRIC_TEMPLATES_PATH}/${encodeURIComponent(template.id)}`;
  }

  /** @param template a version @returns the line under its name */
  subtitleOf(template: RubricVersion): string {
    return this.i18n.t('admin.rubricTemplates.version', { version: template.version });
  }

  /** @param template a version @returns the ⋮ entries it allows */
  actionsOf(template: RubricVersion): GenericMenuItem[] {
    if (template.state === 'PUBLISHED') {
      return [{ id: NEXT_VERSION, label: this.i18n.t('admin.rubricTemplates.nextVersion') }];
    }
    if (template.state === 'DRAFT') {
      return [
        { id: EDIT, label: this.i18n.t('admin.rubricTemplates.edit') },
        { id: DELETE_DRAFT, label: this.i18n.t('admin.rubricTemplates.delete'), danger: true },
      ];
    }
    return [];
  }

  /** @param template a version @returns the badge tone that goes with its state text */
  toneOf(template: RubricVersion): 'success' | 'secondary' | 'neutral' {
    return template.state === 'PUBLISHED'
      ? 'success'
      : template.state === 'DRAFT'
        ? 'secondary'
        : 'neutral';
  }

  /** A plain click opens the editor in the app; modified clicks open a new tab. */
  open(event: MouseEvent, template: RubricVersion): void {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) {
      return;
    }
    event.preventDefault();
    void this.router.navigateByUrl(this.hrefOf(template));
  }

  onAction(template: RubricVersion, item: GenericMenuItem): void {
    if (item.id === EDIT) {
      void this.router.navigateByUrl(this.hrefOf(template));
      return;
    }
    if (item.id === DELETE_DRAFT) {
      this.error.set(null);
      this.deleting.set(template);
      return;
    }
    if (item.id === NEXT_VERSION) {
      // The service does not stop two drafts of the same family: open the one that already
      // exists instead of asking for another.
      const draft = this.draftOf(template);
      if (draft) {
        void this.router.navigateByUrl(this.hrefOf(draft));
        return;
      }
      this.run(this.service.nextVersion(template.id), {
        message: 'admin.rubricTemplates.errors.nextConflict',
      });
    }
  }

  cancelDelete(): void {
    this.deleting.set(null);
  }

  /** Deletes the draft the dialog asked about; the list refreshes without it. */
  confirmDelete(): void {
    const target = this.deleting();
    if (!target || this.busy()) {
      return;
    }
    this.busy.set(true);
    this.service
      .remove(target.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.deleting.set(null);
          this.templates.reload();
        },
        error: (failure: unknown) => {
          this.busy.set(false);
          this.deleting.set(null);
          const status = failureAnswer(failure)?.status;
          this.error.set(this.i18n.t(this.deleteFailureKey(status)));
          // The draft was already deleted from another tab: the list must stop showing it.
          if (status === 404) {
            this.templates.reload();
          }
        },
      });
  }

  /** Creates a draft and opens it to be written: the five dimensions start empty in the editor. */
  create(): void {
    const name = this.name().trim();
    if (!name) {
      // A previous failure of the list is not about an empty name: it would only confuse.
      this.error.set(null);
      this.nameError.set(this.i18n.t('admin.rubricTemplates.create.required'));
      return;
    }
    // The name is unique among the templates (409): it is the field that is wrong.
    this.run(
      this.service.create(name),
      { action: () => this.nameError.set(this.i18n.t('admin.rubricTemplates.create.duplicate')) },
      'admin.rubricTemplates.create.invalid',
    );
  }

  /**
   * @param request the write that creates a version
   * @param conflict what a 409 means for it: its own message, or an action that replaces it
   * @param invalid message of a rejected body (400/422), when the write explains it on its own
   */
  private run(
    request: Observable<RubricVersion>,
    conflict?: { message?: string; action?: () => void },
    invalid?: string,
  ): void {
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
        const status = failureAnswer(failure)?.status;
        if (status === 409 && conflict?.action) {
          conflict.action();
          return;
        }
        this.error.set(this.i18n.t(this.failureKey(status, conflict?.message, invalid)));
      },
    });
  }

  /**
   * @param status HTTP status of the failed write, when it had one
   * @param message the write's own message for a 409, when it has one
   * @param invalid message of a rejected body (400/422), when the write explains it on its own
   * @returns the i18n key that says what happened
   */
  private failureKey(status: number | undefined, message?: string, invalid?: string): string {
    if (status === 409 && message) {
      return message;
    }
    if ((status === 400 || status === 422) && invalid) {
      return invalid;
    }
    return status === 403
      ? 'admin.rubricTemplates.errors.forbidden'
      : 'admin.rubricTemplates.errors.generic';
  }

  /**
   * @param template a version @returns the draft of its family, when it already has one
   *
   * llm-service does not reject a second draft of the same family, so the page opens the existing
   * one instead of creating a duplicate.
   */
  private draftOf(template: RubricVersion): RubricVersion | undefined {
    return this.items().find(
      item => item.family_id === template.family_id && item.state === 'DRAFT',
    );
  }

  /**
   * @param status HTTP status of the failed delete, when it had one
   * @returns the i18n key that says why the draft could not be deleted
   */
  private deleteFailureKey(status: number | undefined): string {
    if (status === 409) {
      return 'admin.rubricTemplates.errors.deleteConflict';
    }
    if (status === 404) {
      return 'admin.rubricTemplates.errors.deleteMissing';
    }
    return status === 403
      ? 'admin.rubricTemplates.errors.forbidden'
      : 'admin.rubricTemplates.errors.generic';
  }
}
