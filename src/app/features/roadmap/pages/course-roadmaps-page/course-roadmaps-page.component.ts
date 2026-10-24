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
import { ActivatedRoute, RouterLink } from '@angular/router';

import { concat, last, map, type Observable } from 'rxjs';

import {
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericCheckbox,
  GenericConfirmModal,
  GenericDrawer,
  GenericEmptyState,
  GenericInput,
  GenericModal,
  GenericRadioGroup,
  type GenericRadioOption,
  GenericSelect,
  type GenericSelectOption,
  GenericSpinner,
  GenericSwitch,
  GenericViewToggle,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { ToastService } from '../../../../core/services/toast.service';
import { CohortGroupsService } from '../../../courses/data-access/cohort-groups.service';
import { cohortDisplayName } from '../../../courses/data-access/cohort-settings.models';
import { CoursesService } from '../../../courses/data-access/courses.service';
import { LoggerService } from '../../../../core/logger/logger.service';
import {
  groupUncoveredMessage,
  managementErrorKey,
  type RoadmapManagementAction,
} from '../../data-access/course-roadmaps/course-roadmaps-error-message';
import {
  type ClonedRoadmap,
  type CourseRoadmap,
  isForSomeGroups,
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

/** Values of the "who sees it" radio group of the edit drawer (HU-61, T-61.3). */
const AUDIENCE_ALL = 'all';
const AUDIENCE_GROUPS = 'groups';

/** Backend errors about the chosen groups: shown at the groups field, not as a toast. */
const GROUP_ERRORS = new Set([
  'roadmap.groups-required',
  'roadmap.group-unknown',
  'ROADMAP_GROUPS_REQUIRED',
  'ROADMAP_GROUP_UNKNOWN',
]);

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
    RouterLink,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericCheckbox,
    GenericConfirmModal,
    GenericDrawer,
    GenericEmptyState,
    GenericInput,
    GenericModal,
    GenericRadioGroup,
    GenericSelect,
    GenericSpinner,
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
  private readonly logger = inject(LoggerService);
  private readonly i18n = inject(I18nPort);
  private readonly courses = inject(CoursesService);
  private readonly cohortGroups = inject(CohortGroupsService);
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

  /** Groups of the course in Courses, to choose who sees each roadmap (HU-61, T-61.3). */
  readonly groups = this.cohortGroups.listGroups(() => this.courseId() || undefined);
  readonly courseGroups = computed(() => (this.groups.hasValue() ? this.groups.value() : []));
  readonly groupNames = computed(
    () => new Map(this.courseGroups().map(group => [group.id, group.name])),
  );

  /**
   * Groups of the edited roadmap that still exist in the course. A group deleted in Courses has
   * no checkbox, so it is dropped on save instead of being sent back (the backend rejects it).
   * While the groups are not read, the chosen ones stay as they are.
   */
  readonly editKnownGroupIds = computed(() =>
    this.groups.hasValue()
      ? this.editGroupIds().filter(id => this.groupNames().has(id))
      : this.editGroupIds(),
  );
  /** Groups of the edited roadmap deleted in Courses; the drawer says they go away on save. */
  readonly editDeletedGroups = computed(
    () => this.editGroupIds().length - this.editKnownGroupIds().length,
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
  /** `all` (every student of the course) or `groups` (only `editGroupIds`). */
  readonly editAudience = signal<string | undefined>(AUDIENCE_ALL);
  readonly editGroupIds = signal<readonly string[]>([]);
  readonly editGroupsError = signal('');

  readonly archiveOpen = signal(false);
  readonly archiveError = signal('');
  readonly sectionSourceConfirmOpen = signal(false);
  readonly sectionSourceRoadmap = signal<CourseRoadmap | null>(null);
  readonly sectionSourceTarget = signal<'COURSE' | 'OWN'>('OWN');
  /** Reconcile a failed write before another attempt; never retry an absent or primary row. */
  readonly canArchive = computed(() => {
    const selected = this.archiving();
    const current = this.roadmaps().find(row => row.roadmapId === selected?.roadmapId);
    return (
      !this.saving() &&
      !this.readOnly() &&
      this.list.status() === 'resolved' &&
      !!current &&
      !current.isPrimary
    );
  });
  readonly archiving = signal<CourseRoadmap | null>(null);

  readonly cloneOpen = signal(false);
  readonly cloning = signal<CourseRoadmap | null>(null);
  readonly cloneTarget = signal('');
  readonly cloneName = signal('');
  readonly cloneTargetError = signal('');
  readonly cloneNameError = signal('');
  /** Failure that is not about a field (not the owner, archived course...), shown in the dialog. */
  readonly cloneError = signal('');
  readonly cloneCoursesState = signal<'loading' | 'ready' | 'error'>('loading');
  /** The courses failed to load because the session is gone, so the message says to sign in. */
  readonly cloneSessionFailed = signal(false);
  /** Filled when something of the copy lost its anchor to Courses: replaces the form. */
  readonly cloneResult = signal<ClonedRoadmap | null>(null);
  private readonly cloneCourses = signal<readonly { id: string; label: string }[]>([]);

  /** Courses of the teacher that can receive the copy; the current one is marked. */
  readonly cloneTargetOptions = computed<GenericSelectOption[]>(() =>
    this.cloneCourses().map(course => ({
      value: course.id,
      label:
        course.id === this.courseId()
          ? this.i18n.t('courseRoadmaps.clone.thisCourse', { name: course.label })
          : course.label,
    })),
  );

  readonly scopeOptions = computed<GenericRadioOption[]>(() =>
    PROGRESS_SCOPES.map(scope => ({
      value: scope,
      label: this.i18n.t(`courseRoadmaps.scope.${scope}`),
      description: this.i18n.t(`courseRoadmaps.scopeHint.${scope}`),
    })),
  );

  readonly audienceOptions = computed<GenericRadioOption[]>(() => [
    {
      value: AUDIENCE_ALL,
      label: this.i18n.t('courseRoadmaps.audience.allLabel'),
      description: this.i18n.t('courseRoadmaps.audience.allHint'),
    },
    {
      value: AUDIENCE_GROUPS,
      label: this.i18n.t('courseRoadmaps.audience.groupsLabel'),
      description: this.i18n.t('courseRoadmaps.audience.groupsHint'),
    },
  ]);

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
        this.fail(error, 'settings');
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
    this.service.create(id, name, this.roadmaps().length > 0 ? 'OWN' : undefined).subscribe({
      next: created => {
        this.saving.set(false);
        this.createOpen.set(false);
        this.toast.success(this.i18n.t('courseRoadmaps.feedback.created', { name: created.name }));
        this.list.reload();
        this.focusHeading();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.fail(error, 'create', this.createError, () => this.focusField(this.createInput()));
      },
    });
  }

  // ── Edit (name, XP mode and who sees it) ───────────────────────────────────

  openEdit(roadmap: CourseRoadmap): void {
    if (this.saving()) return;
    this.editing.set(roadmap);
    this.editName.set(roadmap.name);
    this.editScope.set(roadmap.progressScope);
    this.editError.set('');
    this.editAudience.set(isForSomeGroups(roadmap) ? AUDIENCE_GROUPS : AUDIENCE_ALL);
    this.editGroupIds.set(roadmap.groupIds ?? []);
    this.editGroupsError.set('');
    this.editOpen.set(true);
  }

  /** Adds or removes one group of the roadmap being edited. */
  toggleGroup(groupId: string, checked: boolean): void {
    this.editGroupsError.set('');
    this.editGroupIds.update(ids =>
      checked ? [...ids.filter(id => id !== groupId), groupId] : ids.filter(id => id !== groupId),
    );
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
    const all = this.editAudience() !== AUDIENCE_GROUPS;
    const groupIds = all ? [] : this.editKnownGroupIds();
    if (!all && groupIds.length === 0) {
      this.editGroupsError.set(this.i18n.t('courseRoadmaps.errors.groupsRequired'));
      return;
    }
    const scope = this.editScope() as ProgressScope | undefined;
    const patch = {
      ...(name !== roadmap.name ? { name } : {}),
      ...(scope && scope !== roadmap.progressScope ? { progressScope: scope } : {}),
    };
    // One call per thing that changed: the name and XP mode, and who sees it.
    const steps: Observable<CourseRoadmap>[] = [];
    if (Object.keys(patch).length > 0) steps.push(this.service.update(roadmap.roadmapId, patch));
    if (audienceChanged(roadmap, all, groupIds)) {
      steps.push(this.service.assignGroups(roadmap.roadmapId, all, groupIds));
    }
    if (steps.length === 0) {
      this.editOpen.set(false);
      return;
    }
    this.saving.set(true);
    concat(...steps)
      .pipe(last())
      .subscribe({
        next: saved => {
          this.saving.set(false);
          this.editOpen.set(false);
          this.toast.success(this.i18n.t('courseRoadmaps.feedback.saved', { name: saved.name }));
          this.list.reload();
        },
        error: (error: unknown) => {
          this.saving.set(false);
          this.failEdit(error);
        },
      });
  }

  /**
   * A group error shows at the groups field and reads the groups again; the rest as usual. The
   * list is read again too: the name or XP mode may have been saved before the groups failed.
   */
  private failEdit(error: unknown): void {
    const code = error instanceof RoadmapApiError ? error.code : 'unknown';
    if (GROUP_ERRORS.has(code)) {
      this.editGroupsError.set(
        (error instanceof RoadmapApiError
          ? groupUncoveredMessage(code, error.params, this.courseGroups(), (key, params) =>
              this.i18n.t(key, params),
            )
          : undefined) ?? this.i18n.t(roadmapErrorKey(code)),
      );
      this.groups.reload();
      this.list.reload();
      return;
    }
    this.fail(error, 'update', this.editError);
  }

  /** Ask before changing whether a non-primary roadmap follows the course sections. */
  askSectionSourceChange(roadmap: CourseRoadmap): void {
    if (this.saving() || this.readOnly() || roadmap.isPrimary) return;
    this.sectionSourceRoadmap.set(roadmap);
    this.sectionSourceTarget.set(roadmap.sectionSource === 'OWN' ? 'COURSE' : 'OWN');
    this.sectionSourceConfirmOpen.set(true);
  }

  confirmSectionSourceChange(): void {
    const roadmap = this.sectionSourceRoadmap();
    if (this.saving() || this.readOnly() || !roadmap || roadmap.isPrimary) return;
    const sectionSource = this.sectionSourceTarget();
    this.saving.set(true);
    this.service.update(roadmap.roadmapId, { sectionSource }).subscribe({
      next: () => {
        this.saving.set(false);
        this.toast.success(
          this.i18n.t(
            sectionSource === 'OWN'
              ? 'courseRoadmaps.feedback.sectionSourceOwn'
              : 'courseRoadmaps.feedback.sectionSourceCourse',
            { name: roadmap.name },
          ),
        );
        this.list.reload();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.fail(error, 'update');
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
        this.fail(error, 'primary');
      },
    });
  }

  // ── Archive ────────────────────────────────────────────────────────────────

  askArchive(roadmap: CourseRoadmap): void {
    if (this.saving() || this.readOnly() || roadmap.isPrimary) return;
    this.archiveError.set('');
    this.archiving.set(roadmap);
    this.archiveOpen.set(true);
  }

  cancelArchive(): void {
    if (this.saving()) return;
    this.archiveOpen.set(false);
  }

  confirmArchive(): void {
    const roadmap = this.archiving();
    if (!this.canArchive() || !roadmap) return;
    this.archiveError.set('');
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
        this.archiveError.set(this.failureMessage(error, 'archive'));
        // The response may have been lost after a successful write. Read before retrying.
        this.list.reload();
      },
    });
  }

  // ── Clone ──────────────────────────────────────────────────────────────────

  /** Opens the dialog; the destination is chosen on purpose, it starts empty. */
  openClone(roadmap: CourseRoadmap): void {
    if (this.saving()) return;
    this.cloning.set(roadmap);
    this.cloneTarget.set('');
    this.cloneName.set(this.i18n.t('courseRoadmaps.clone.copyName', { name: roadmap.name }));
    this.cloneTargetError.set('');
    this.cloneNameError.set('');
    this.cloneError.set('');
    this.cloneResult.set(null);
    this.loadCloneCourses();
    this.cloneOpen.set(true);
  }

  closeClone(): void {
    this.cloneOpen.set(false);
  }

  /** Courses of the teacher that are not archived (an archived course cannot receive a copy). */
  loadCloneCourses(): void {
    this.cloneSessionFailed.set(false);
    this.cloneCoursesState.set('loading');
    this.courses.getMyCohorts().subscribe({
      next: cohorts => {
        this.cloneCourses.set(
          cohorts
            .filter(cohort => cohort.status !== 'ARCHIVED')
            .map(cohort => ({ id: cohort.id, label: cohortDisplayName(cohort) })),
        );
        this.cloneCoursesState.set('ready');
      },
      error: (error: unknown) => {
        const failure = this.diagnose(error, 'courses');
        this.cloneSessionFailed.set(failure.status === 401 || failure.status === 403);
        this.cloneCoursesState.set('error');
      },
    });
  }

  submitClone(event: Event): void {
    event.preventDefault();
    const roadmap = this.cloning();
    if (this.saving() || !roadmap) return;
    const target = this.cloneTarget();
    const name = this.cloneName().trim();
    this.cloneError.set('');
    this.cloneTargetError.set(target ? '' : this.i18n.t('courseRoadmaps.clone.targetRequired'));
    this.cloneNameError.set(this.validateName(name));
    if (!target || this.cloneNameError()) return;
    this.saving.set(true);
    this.service
      .clone(roadmap.roadmapId, target, name, target === this.courseId() ? 'OWN' : undefined)
      .subscribe({
        next: cloned => {
          this.saving.set(false);
          this.toast.success(this.i18n.t('courseRoadmaps.feedback.cloned', { name: cloned.name }));
          const here = cloned.courseId === this.courseId();
          if (here) this.list.reload();
          if (cloned.unlinked.length > 0) {
            this.cloneResult.set(cloned);
            return;
          }
          this.cloneOpen.set(false);
          // The row the teacher was on can be redrawn with the new list.
          if (here) this.focusHeading();
        },
        error: (error: unknown) => {
          this.saving.set(false);
          this.failClone(error);
        },
      });
  }

  /** A name error shows at the name field; any other one inside the dialog, so it keeps its place. */
  private failClone(error: unknown): void {
    const code = error instanceof RoadmapApiError ? error.code : 'unknown';
    const message = this.failureMessage(error, 'clone');
    if (isNameError(code)) {
      this.cloneNameError.set(message);
      return;
    }
    this.cloneError.set(message);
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
  private fail(
    error: unknown,
    action: RoadmapManagementAction,
    field?: WritableSignal<string>,
    refocus?: () => void,
  ): void {
    const code = error instanceof RoadmapApiError ? error.code : 'unknown';
    const message = this.failureMessage(error, action);
    if (code === 'roadmap.multiple-not-allowed' || code === 'ROADMAP_MULTIPLE_NOT_ALLOWED')
      this.settings.reload();
    if (field && isNameError(code)) {
      field.set(message);
      refocus?.();
      return;
    }
    this.toast.error(message);
    this.list.reload();
  }

  /** Retains only correlation metadata, never server text, payloads or form values. */
  private diagnose(error: unknown, action: RoadmapManagementAction): RoadmapApiError {
    const failure = error instanceof RoadmapApiError ? error : toRoadmapApiError(action, error);
    this.logger.error('Course roadmap operation failed', {
      operation: action,
      status: failure.status,
      code: failure.code,
      traceId: failure.traceId,
    });
    return failure;
  }

  private failureMessage(error: unknown, action: RoadmapManagementAction): string {
    const failure = this.diagnose(error, action);
    const uncovered = groupUncoveredMessage(
      failure.code,
      failure.params,
      this.courseGroups(),
      (key, params) => this.i18n.t(key, params),
    );
    if (uncovered) return uncovered;
    if (
      action !== 'clone' &&
      (failure.code === 'course.archived' || failure.code === 'ROADMAP_COURSE_ARCHIVED')
    ) {
      this.archivedByBackend.set(true);
    }
    const key = managementErrorKey(failure.code, failure.status, action === 'clone');
    const reason = this.i18n.t(key);
    const sharedCloneError = action === 'clone' && key === 'courseRoadmaps.errors.conflict';
    if (!key.startsWith('courseRoadmaps.recovery.') && !sharedCloneError) return reason;
    return this.i18n.t('courseRoadmaps.recovery.context', {
      action: this.i18n.t('courseRoadmaps.recovery.actions.' + action),
      reason,
    });
  }

  private focusField(host: ElementRef<HTMLElement> | undefined): void {
    host?.nativeElement.querySelector<HTMLElement>('input')?.focus();
  }

  /** Moves focus to the heading after the overlay that was open gave it back to its trigger. */
  private focusHeading(): void {
    afterNextRender(() => this.heading().nativeElement.focus(), { injector: this.injector });
  }
}

/** Whether the chosen audience differs from the saved one (the order of the groups does not count). */
function audienceChanged(
  roadmap: CourseRoadmap,
  all: boolean,
  groupIds: readonly string[],
): boolean {
  if (all === isForSomeGroups(roadmap)) return true;
  if (all) return false;
  const saved = new Set(roadmap.groupIds ?? []);
  return saved.size !== groupIds.length || groupIds.some(id => !saved.has(id));
}
