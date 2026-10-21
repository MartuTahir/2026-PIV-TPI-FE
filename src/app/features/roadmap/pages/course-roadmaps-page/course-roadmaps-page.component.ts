import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  linkedSignal,
  signal,
  viewChild,
  type WritableSignal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';

import { map } from 'rxjs';

import {
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericDrawer,
  GenericEmptyState,
  GenericInput,
  GenericModal,
  GenericRadioGroup,
  type GenericRadioOption,
  GenericSkeleton,
  GenericSwitch,
  GenericViewToggle,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { ToastService } from '../../../../core/services/toast.service';
import {
  type CourseRoadmap,
  isNameError,
  PROGRESS_SCOPES,
  type ProgressScope,
  ROADMAP_NAME_MAX_LENGTH,
  roadmapErrorKey,
} from '../../data-access/course-roadmaps/course-roadmaps.models';
import { CourseRoadmapsService } from '../../data-access/course-roadmaps/course-roadmaps.service';
import {
  readRoadmapsView,
  type RoadmapsViewPreference,
  storeRoadmapsView,
} from '../../data-access/course-roadmaps/roadmaps-view-preference';
import {
  RoadmapApiError,
  toRoadmapApiError,
} from '../../data-access/roadmap-http/http-roadmap.adapter';
import { CourseRoadmapsListComponent } from '../../ui/course-roadmaps-list/course-roadmaps-list.component';

/**
 * Roadmaps of a course for the teacher (`teacher/course/:id/roadmaps`, HU-57, T-57.3): allow
 * several roadmaps, create, rename, pick the primary one, choose the XP mode and archive, all
 * without leaving the screen. One list read (`httpResource`) reloaded after each change, never a
 * call per row.
 *
 * Default view: `list` (short, dense management data); the teacher can switch to cards and the
 * choice is remembered. Create is an inline panel and edit a drawer (overlays-and-disclosure);
 * only the archive confirmation, which cannot be undone, is a modal.
 */
@Component({
  selector: 'app-course-roadmaps-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CourseRoadmapsListComponent,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericDrawer,
    GenericEmptyState,
    GenericInput,
    GenericModal,
    GenericRadioGroup,
    GenericSkeleton,
    GenericSwitch,
    GenericViewToggle,
    OverlayFocusDirective,
    TPipe,
  ],
  templateUrl: './course-roadmaps-page.component.html',
  styleUrl: './course-roadmaps-page.component.css',
})
export class CourseRoadmapsPageComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly service = inject(CourseRoadmapsService);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nPort);
  private readonly injector = inject(Injector);

  readonly nameMaxLength = ROADMAP_NAME_MAX_LENGTH;

  /** Route that carries the course (`teacher/course/:id`, the parent of this tab). */
  private readonly courseRoute = this.route.parent ?? this.route;

  /** Course of the parent route. */
  readonly courseId = toSignal(
    this.courseRoute.paramMap.pipe(map(params => params.get('id') ?? '')),
    { initialValue: this.courseRoute.snapshot.paramMap.get('id') ?? '' },
  );

  readonly list = this.service.listResource(this.courseId);
  readonly settings = this.service.settingsResource(this.courseId);

  readonly roadmaps = computed<readonly CourseRoadmap[]>(() =>
    this.list.hasValue() ? this.list.value() : [],
  );

  /** Message of a failed list read, by backend error code (e.g. not the owner of the course). */
  readonly listErrorKey = computed(() => {
    const error = this.list.error();
    return error ? roadmapErrorKey(toRoadmapApiError('listRoadmaps', error).code) : '';
  });

  /** A change answered `course.archived`: the course became read-only after the list was read. */
  private readonly archivedByBackend = signal(false);

  /** Course archived in Courses: every roadmap is read-only (RF-CUR-09). */
  readonly readOnly = computed(
    () => this.archivedByBackend() || this.roadmaps().some(roadmap => roadmap.archived),
  );

  /** State of the switch; follows the settings read and the answer of each change. */
  readonly allowMultiple = linkedSignal(() =>
    this.settings.hasValue() ? this.settings.value().multipleRoadmapsAllowed : false,
  );

  /** The first roadmap can always be created; another one needs the setting on. */
  readonly canCreate = computed(
    () =>
      !this.readOnly() &&
      this.list.hasValue() &&
      (this.roadmaps().length === 0 || this.allowMultiple()),
  );

  /** One change at a time: every action waits for the one in flight. */
  readonly saving = signal(false);

  readonly viewMode = signal<RoadmapsViewPreference>(readRoadmapsView());

  readonly createOpen = signal(false);
  readonly createName = signal('');
  readonly createError = signal('');

  readonly editOpen = signal(false);
  readonly editing = signal<CourseRoadmap | null>(null);
  readonly editName = signal('');
  readonly editScope = signal<string | undefined>(undefined);
  readonly editError = signal('');

  readonly archiveOpen = signal(false);
  readonly archiving = signal<CourseRoadmap | null>(null);

  readonly scopeOptions = computed<GenericRadioOption[]>(() =>
    PROGRESS_SCOPES.map(scope => ({
      value: scope,
      label: this.i18n.t(`courseRoadmaps.scope.${scope}`),
      description: this.i18n.t(`courseRoadmaps.scopeHint.${scope}`),
    })),
  );

  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');
  private readonly createInput = viewChild('createInput', { read: ElementRef });

  constructor() {
    effect(() => storeRoadmapsView(this.viewMode()));
  }

  // ── Settings ───────────────────────────────────────────────────────────────

  toggleMultiple(allowed: boolean): void {
    const id = this.courseId();
    if (this.saving() || this.readOnly() || !id) {
      this.allowMultiple.set(!allowed);
      return;
    }
    this.saving.set(true);
    this.service.updateSettings(id, allowed).subscribe({
      next: settings => {
        this.saving.set(false);
        this.allowMultiple.set(settings.multipleRoadmapsAllowed);
        this.toast.success(
          this.i18n.t(
            settings.multipleRoadmapsAllowed
              ? 'courseRoadmaps.feedback.multipleOn'
              : 'courseRoadmaps.feedback.multipleOff',
          ),
        );
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.allowMultiple.set(!allowed);
        this.fail(error);
      },
    });
  }

  // ── Create ─────────────────────────────────────────────────────────────────

  openCreate(): void {
    this.createName.set('');
    this.createError.set('');
    this.createOpen.set(true);
    afterNextRender(() => this.focusField(this.createInput()), { injector: this.injector });
  }

  closeCreate(): void {
    this.createOpen.set(false);
  }

  submitCreate(event: Event): void {
    event.preventDefault();
    const id = this.courseId();
    const name = this.createName().trim();
    if (this.saving() || !id) return;
    const invalid = this.validateName(name);
    if (invalid) {
      this.createError.set(invalid);
      this.focusField(this.createInput());
      return;
    }
    this.saving.set(true);
    this.service.create(id, name).subscribe({
      next: created => {
        this.saving.set(false);
        this.createOpen.set(false);
        this.toast.success(this.i18n.t('courseRoadmaps.feedback.created', { name: created.name }));
        this.list.reload();
        this.focusHeading();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.fail(error, this.createError, () => this.focusField(this.createInput()));
      },
    });
  }

  // ── Edit (name and XP mode) ────────────────────────────────────────────────

  openEdit(roadmap: CourseRoadmap): void {
    if (this.saving()) return;
    this.editing.set(roadmap);
    this.editName.set(roadmap.name);
    this.editScope.set(roadmap.progressScope);
    this.editError.set('');
    this.editOpen.set(true);
  }

  closeEdit(): void {
    this.editOpen.set(false);
  }

  submitEdit(event: Event): void {
    event.preventDefault();
    const roadmap = this.editing();
    if (this.saving() || !roadmap) return;
    const name = this.editName().trim();
    const invalid = this.validateName(name);
    if (invalid) {
      this.editError.set(invalid);
      return;
    }
    const scope = this.editScope() as ProgressScope | undefined;
    const patch = {
      ...(name !== roadmap.name ? { name } : {}),
      ...(scope && scope !== roadmap.progressScope ? { progressScope: scope } : {}),
    };
    if (Object.keys(patch).length === 0) {
      this.editOpen.set(false);
      return;
    }
    this.saving.set(true);
    this.service.update(roadmap.roadmapId, patch).subscribe({
      next: saved => {
        this.saving.set(false);
        this.editOpen.set(false);
        this.toast.success(this.i18n.t('courseRoadmaps.feedback.saved', { name: saved.name }));
        this.list.reload();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.fail(error, this.editError);
      },
    });
  }

  // ── Primary ────────────────────────────────────────────────────────────────

  makePrimary(roadmap: CourseRoadmap): void {
    if (this.saving() || this.readOnly() || roadmap.isPrimary) return;
    this.saving.set(true);
    this.service.update(roadmap.roadmapId, { isPrimary: true }).subscribe({
      next: () => {
        this.saving.set(false);
        this.toast.success(this.i18n.t('courseRoadmaps.feedback.primary', { name: roadmap.name }));
        this.list.reload();
        // The button the teacher pressed goes away with the row it was on.
        this.focusHeading();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.fail(error);
      },
    });
  }

  // ── Archive ────────────────────────────────────────────────────────────────

  askArchive(roadmap: CourseRoadmap): void {
    if (this.saving() || this.readOnly() || roadmap.isPrimary) return;
    this.archiving.set(roadmap);
    this.archiveOpen.set(true);
  }

  cancelArchive(): void {
    this.archiveOpen.set(false);
  }

  confirmArchive(): void {
    const roadmap = this.archiving();
    if (this.saving() || !roadmap) return;
    this.saving.set(true);
    this.service.archive(roadmap.roadmapId).subscribe({
      next: () => {
        this.saving.set(false);
        this.archiveOpen.set(false);
        this.toast.success(this.i18n.t('courseRoadmaps.feedback.archived', { name: roadmap.name }));
        this.list.reload();
        this.focusHeading();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.archiveOpen.set(false);
        this.fail(error);
      },
    });
  }

  // ── Helpers ────────────────────────────────────────────────────────────────

  /** Client-side check of the name, the same rules as the backend (required, up to 120). */
  private validateName(name: string): string {
    if (!name) return this.i18n.t('courseRoadmaps.errors.nameRequired');
    if (name.length > ROADMAP_NAME_MAX_LENGTH) {
      return this.i18n.t('courseRoadmaps.errors.nameTooLong', { max: ROADMAP_NAME_MAX_LENGTH });
    }
    return '';
  }

  /**
   * Explains a failed change. A name error shows at the field; anything else is a toast. The list
   * is read again, since the failure can mean it changed meanwhile (another tab, a race).
   */
  private fail(error: unknown, field?: WritableSignal<string>, refocus?: () => void): void {
    const code = error instanceof RoadmapApiError ? error.code : 'unknown';
    const message = this.i18n.t(roadmapErrorKey(code));
    if (code === 'course.archived') this.archivedByBackend.set(true);
    if (code === 'roadmap.multiple-not-allowed') this.settings.reload();
    if (field && isNameError(code)) {
      field.set(message);
      refocus?.();
      return;
    }
    this.toast.error(message);
    this.list.reload();
  }

  private focusField(host: ElementRef<HTMLElement> | undefined): void {
    host?.nativeElement.querySelector<HTMLElement>('input')?.focus();
  }

  /** Moves focus to the heading after the overlay that was open gave it back to its trigger. */
  private focusHeading(): void {
    afterNextRender(() => this.heading().nativeElement.focus(), { injector: this.injector });
  }
}
