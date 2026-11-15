import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  GenericButton,
  GenericCallout,
  GenericDrawer,
  GenericInput,
  GenericSpinner,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { errorStatus, userErrorMessage } from '../../../../../core/http/user-error-message';
import { I18nPort, TPipe } from '../../../../../core/i18n';
import { ToastService } from '../../../../../core/services/toast.service';
import {
  CONTENT_DESCRIPTION_MAX_LENGTH,
  CONTENT_TITLE_MAX_LENGTH,
  CourseContent,
} from '../../../../courses/data-access/course-content.models';
import { CourseContentService } from '../../../../courses/data-access/course-content.service';
import { SectionResource } from '../section-resource';

/**
 * Edits the title and the description of a resource without replacing it: its id, its file or
 * address and the reading nodes that use it stay as they are. It reads the content first to know
 * the description and the revision; if someone saved in between, the save fails with a notice,
 * the revision is read again and the teacher confirms by saving once more.
 */
@Component({
  selector: 'app-content-details-dialog',
  standalone: true,
  imports: [
    GenericButton,
    GenericCallout,
    GenericDrawer,
    GenericInput,
    GenericSpinner,
    GenericTextarea,
    TPipe,
  ],
  templateUrl: './content-details-dialog.component.html',
  styleUrl: './content-details-dialog.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ContentDetailsDialogComponent implements OnInit {
  /** The resource whose title and description are edited. */
  readonly resource = input.required<SectionResource>();
  /** The content as it was saved. */
  readonly saved = output<CourseContent>();
  /** The teacher closed the dialog without saving. */
  readonly closed = output<void>();

  private readonly contents = inject(CourseContentService);
  private readonly i18n = inject(I18nPort);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly titleMax = CONTENT_TITLE_MAX_LENGTH;
  protected readonly descriptionMax = CONTENT_DESCRIPTION_MAX_LENGTH;

  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly titleError = signal('');
  protected readonly title = signal('');
  protected readonly description = signal('');

  /** What the server has now: the base to tell what changed and the revision to send. */
  protected readonly base = signal<CourseContent | null>(null);

  protected readonly busy = computed(() => this.loading() || this.saving());
  protected readonly changed = computed(() => {
    const base = this.base();
    if (!base) return false;
    return (
      this.title().trim() !== base.title.trim() ||
      this.description().trim() !== (base.description ?? '').trim()
    );
  });

  ngOnInit(): void {
    this.load(true);
  }

  save(): void {
    const base = this.base();
    if (base?.rowVersion === undefined || this.busy() || !this.changed()) return;
    const title = this.title().trim();
    if (!title) {
      this.titleError.set(this.i18n.t('roadmapNodes.details.titleRequired'));
      return;
    }
    this.titleError.set('');
    this.error.set('');
    this.saving.set(true);
    const description = this.description().trim();
    this.contents
      .updateContent(
        this.resource().id,
        {
          ...(title !== base.title.trim() ? { title } : {}),
          ...(description !== (base.description ?? '').trim() ? { description } : {}),
        },
        base.rowVersion,
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: content => {
          this.saving.set(false);
          this.toast.success(
            this.i18n.t('roadmapNodes.details.done'),
            this.i18n.t('roadmapNodes.details.doneDetail', { name: content.title }),
          );
          this.saved.emit(content);
        },
        error: (error: unknown) => {
          this.saving.set(false);
          if (errorStatus(error) === 409) {
            // Someone saved first: take the new revision and keep what was typed.
            this.error.set(this.i18n.t('roadmapNodes.details.conflict'));
            this.load(false);
            return;
          }
          this.error.set(
            userErrorMessage(error, this.i18n, this.i18n.t('roadmapNodes.details.error')),
          );
        },
      });
  }

  onTitleChange(value: string): void {
    this.title.set(value);
    if (this.titleError()) this.titleError.set('');
  }

  close(): void {
    if (this.saving()) return;
    this.closed.emit();
  }

  /** Reads the content; `prefill` also fills the form (not after a conflict, to keep the draft). */
  private load(prefill: boolean): void {
    this.loading.set(true);
    this.contents
      .getContent(this.resource().id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: content => {
          this.base.set(content);
          if (prefill) {
            this.title.set(content.title);
            this.description.set(content.description ?? '');
          }
          this.loading.set(false);
        },
        error: (error: unknown) => {
          this.loading.set(false);
          this.error.set(
            userErrorMessage(error, this.i18n, this.i18n.t('roadmapNodes.details.loadError')),
          );
        },
      });
  }
}
