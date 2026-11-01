import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import {
  GenericBadge,
  GenericButtonStyle,
  GenericCallout,
  GenericCard,
  GenericIcon,
  GenericIconName,
  GenericSkeleton,
  GenericViewToggle,
  ViewMode,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { OrganizationScopedStorageService } from '../../../../core/organization/organization-scoped-storage.service';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import { CohortContextFacade } from '../../../courses/data-access/cohort-context.facade';
import { CourseAiSettingsComponent } from '../../../courses/pages/course-ai-settings/course-ai-settings.component';
import { CourseAiSectionNavComponent } from '../../../courses/ui/course-ai-section-nav/course-ai-section-nav.component';
import { AuthoringMode } from '../../data-access/authoring-flow.store';
import { AUTHORING_SERVER_SUPPORT } from '../../data-access/authoring-server-support';
import { isNotFound } from '../../data-access/calibration.models';
import { CourseRubricPacksService } from '../../data-access/catalogs-api';
import {
  ChallengeCalibrationService,
  CourseCalibrationRunsService,
  QUIET_WIRE,
} from '../../data-access/course-calibration-api';
import { pendingJobStorage, readPendingJob } from '../../data-access/pending-job';
import { CALIBRATION_HELP } from '../../help-topics';
import {
  AuthoringStartModalComponent,
  ExistingRubricOption,
  StartSource,
} from '../../ui/authoring-start-modal/authoring-start-modal.component';

const VIEW_KEY = 'tpi.view.courseCalibration.hub';

function savedView(): ViewMode {
  try {
    return localStorage.getItem(VIEW_KEY) === 'list' ? 'list' : 'cards';
  } catch {
    return 'cards';
  }
}

/** One of the four ways in, as a card or a row. */
interface HubOption {
  id: 'manual' | AuthoringMode | 'launch';
  icon: GenericIconName;
  /** Why it cannot be used now, as an i18n key; empty when it can. */
  unavailable: string;
}

/**
 * Curso → IA → Calibración: the state of the course's calibration, the course AI choices (saved
 * with the fixed bar) and the four ways to calibrate: by hand, with the platform AI, with another
 * AI, or launching a rubric that is ready.
 */
@Component({
  selector: 'app-calibration-hub-page',
  imports: [
    AuthoringStartModalComponent,
    CourseAiSectionNavComponent,
    CourseAiSettingsComponent,
    GenericBadge,
    GenericButtonStyle,
    GenericCallout,
    GenericCard,
    GenericIcon,
    GenericSkeleton,
    GenericViewToggle,
    HelpHintComponent,
    RouterLink,
    TPipe,
  ],
  templateUrl: './calibration-hub-page.component.html',
  styleUrl: './calibration-hub-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CalibrationHubPageComponent {
  private readonly facade = inject(CohortContextFacade);
  private readonly permissions = inject(PermissionsService);
  private readonly router = inject(Router);
  private readonly runs = inject(CourseCalibrationRunsService);
  private readonly packsApi = inject(CourseRubricPacksService);
  private readonly storage = pendingJobStorage(inject(OrganizationScopedStorageService));

  protected readonly help = CALIBRATION_HELP;
  readonly courseId = computed<string | undefined>(() => this.facade.cohort()?.id);
  /** Read-only teachers and archived cohorts see everything and change nothing. */
  readonly canWrite = this.facade.canWrite;
  readonly canAuthor = computed(
    () =>
      this.canWrite() &&
      this.permissions.can('authorCourseRubric') &&
      this.permissions.can('startCourseCalibration'),
  );

  private readonly active = this.runs.activeResource(this.courseId, QUIET_WIRE);
  private readonly activeRun = inject(ChallengeCalibrationService).runResource(() => {
    const courseId = this.courseId();
    const runId = this.active.value()?.calibration_run_id;
    return courseId && runId ? { courseId, runId } : undefined;
  }, QUIET_WIRE);
  private readonly packs = this.packsApi.packsResource(this.courseId);

  /** `loading` until the server answers; a 404 means the course has no active calibration. */
  readonly state = computed<'loading' | 'active' | 'inactive' | 'unknown'>(() => {
    if (this.active.value()) return 'active';
    const error = this.active.error();
    if (error) return isNotFound(error) ? 'inactive' : 'unknown';
    return this.active.isLoading() || !this.courseId() ? 'loading' : 'inactive';
  });

  /** "Entrega TP1 · Recursión · v2", once the run and the rubric are known. */
  readonly currentName = computed(() => {
    const rubricId = this.activeRun.value()?.rubric_version_id;
    const pack = this.packs.value()?.items.find(item => item.id === rubricId);
    return pack ? `${pack.name} · v${pack.version}` : '';
  });

  readonly publishedRubrics = computed<ExistingRubricOption[]>(() => {
    const activeRubric = this.activeRun.value()?.rubric_version_id;
    return (this.packs.value()?.items ?? [])
      .filter(item => item.state === 'PUBLISHED')
      .map(item => ({
        id: item.id,
        name: item.name,
        version: item.version,
        active: item.id === activeRubric,
      }));
  });

  /** A platform AI request left running in this browser, to resume it. */
  readonly pending = computed(() => {
    const id = this.courseId();
    return id ? readPendingJob(id, this.storage) : null;
  });

  readonly view = signal<ViewMode>(savedView());
  readonly options = computed<HubOption[]>(() => {
    const author = this.canAuthor() ? '' : 'calibrationFlow.hub.needsWrite';
    return [
      {
        id: 'manual',
        icon: 'edit',
        unavailable: AUTHORING_SERVER_SUPPORT.manual ? author : 'calibrationFlow.common.notYet',
      },
      { id: 'ai', icon: 'bot', unavailable: author },
      { id: 'external', icon: 'link', unavailable: author },
      { id: 'launch', icon: 'play', unavailable: '' },
    ];
  });

  readonly startMode = signal<AuthoringMode>('ai');
  readonly startOpen = signal(false);
  protected readonly nextVersionAvailable = AUTHORING_SERVER_SUPPORT.nextVersion;

  setView(mode: ViewMode): void {
    this.view.set(mode);
    try {
      localStorage.setItem(VIEW_KEY, mode);
    } catch {
      // The view is a preference: without storage it simply is not remembered.
    }
  }

  /** @param option the card the teacher picked */
  choose(option: HubOption): void {
    if (option.unavailable) return;
    if (option.id === 'launch') {
      void this.router.navigate(this.base('launch'));
      return;
    }
    if (option.id === 'manual') return;
    this.startMode.set(option.id);
    this.startOpen.set(true);
  }

  /** The starting point was chosen: the creation flow opens on the criteria. */
  start(choice: { source: StartSource; baseId: string | null }): void {
    void this.router.navigate(this.base('create'), {
      queryParams: { mode: this.startMode(), from: choice.baseId ?? undefined },
    });
  }

  /** @returns the route of a calibration page of this course */
  base(...rest: string[]): string[] {
    return ['/courses', this.courseId() ?? '', 'ai-consumption', 'calibration', ...rest];
  }
}
