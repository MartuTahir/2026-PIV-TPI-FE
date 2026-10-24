import { Component, computed, inject, signal } from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericSpinner,
  GenericTabs,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { ToastService } from '../../../../core/services/toast.service';
import { injectCourseName } from '../../data-access/course-name';
import { roadmapFailureStatus } from '../../data-access/load-failure';
import {
  type CourseMentor,
  CourseMentorService,
  DEFAULT_COURSE_MENTOR,
} from '../../data-access/mentor/course-mentor.service';
import { RoadmapStore } from '../../data-access/roadmap/roadmap.store';
import { RoadmapCourseStatusComponent } from '../../embeds/course-status/roadmap-course-status.component';
import { MentorEditorComponent } from '../../ui/mentor-editor/mentor-editor.component';
import { BackLinkComponent } from '../../../../shared/ui/back-link/back-link.component';

/** Tabs of the course editor (T-69.2), plus the roadmaps and the badges of the course (M-09). */
type EditorTab = 'map' | 'roadmaps' | 'guide' | 'badges';

/** Child route of the roadmaps tab (T-57.3). */
const ROADMAPS_PATH = 'roadmaps';

/** Child route of the badges tab (M-09): the same screen the course opens from elsewhere. */
const BADGES_PATH = 'badges';

/** Value of `?tab=` that opens the guide tab. */
const GUIDE_TAB_PARAM = 'guia';

/**
 * Map of a course roadmap for the teacher (`teacher/course/:id/map`). The nodes of each unit are
 * edited inside its section, in the course content of Courses; this page draws the whole roadmap
 * as a tree and is reached from there («Roadmap»). It opens the course and syncs it with Courses
 * like the course content does (`RoadmapCourseStatusComponent`), and leads back to the course.
 *
 * The tabs are the map, the guide character, the roadmaps of the course and its badges. The
 * roadmaps and the badges are child routes (`roadmaps`, `badges`); `?roadmap=<id>` on the map
 * opens one of the course's non-primary roadmaps instead of the primary one.
 */
@Component({
  selector: 'app-course-editor-page',
  standalone: true,
  imports: [
    BackLinkComponent,
    GenericTitle,
    RouterLink,
    RouterOutlet,
    RoadmapCourseStatusComponent,
    MentorEditorComponent,
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericSpinner,
    GenericTabs,
    TPipe,
  ],
  templateUrl: './course-editor-page.component.html',
  styleUrl: './course-editor-page.component.css',
})
export class CourseEditorPageComponent {
  readonly store = inject(RoadmapStore);
  private readonly route = inject(ActivatedRoute);

  /** Course of the route; reading it as a signal keeps the page right if only `:id` changes. */
  readonly courseCohortId = toSignal(
    this.route.paramMap.pipe(map(params => params.get('id') ?? '')),
    { initialValue: this.route.snapshot.paramMap.get('id') ?? '' },
  );

  /** Non-primary roadmap the map opens (`?roadmap=<id>`, T-57.3); `null` is the primary one. */
  readonly roadmapId = toSignal(
    this.route.queryParamMap.pipe(map(params => params.get('roadmap'))),
    { initialValue: this.route.snapshot.queryParamMap.get('roadmap') },
  );

  /** Name of the course from Courses: the roadmap itself only knows the course id. */
  readonly courseName = injectCourseName(this.courseCohortId);

  readonly counts = computed(() => {
    const sections = this.store.sections();
    return {
      sections: sections.length,
      nodes: sections.reduce((n, s) => n + s.activities.length, 0),
      prerequisites: this.store.connections().length,
    };
  });

  private readonly mentors = inject(CourseMentorService);
  private readonly i18n = inject(I18nPort);
  private readonly toast = inject(ToastService);

  private readonly router = inject(Router);

  /** Child route shown in the outlet (`map` or `roadmaps`), kept up to date on every navigation. */
  private readonly childPath = toSignal(
    this.router.events.pipe(
      filter(event => event instanceof NavigationEnd),
      map(() => this.currentChildPath()),
    ),
    { initialValue: this.currentChildPath() },
  );

  /**
   * Tab drawn by the router outlet (map, roadmaps or badges). The guide is drawn in place, so its
   * panel never shares the outlet's ids.
   */
  readonly routedTab = computed<Exclude<EditorTab, 'guide'>>(() => {
    const tab = this.activeTab();
    return tab === 'guide' ? 'map' : tab;
  });

  private readonly guideQuery = toSignal(
    this.route.queryParamMap.pipe(map(params => params.get('tab') === GUIDE_TAB_PARAM)),
    { initialValue: this.route.snapshot.queryParamMap.get('tab') === GUIDE_TAB_PARAM },
  );

  /**
   * Tab of the page: the map (default, as «Roadmap» opens), the guide character (T-69.2), the
   * roadmaps of the course (T-57.3) or its badges (M-09).
   */
  readonly activeTab = computed<EditorTab>(() => {
    if (this.guideQuery()) return 'guide';
    if (this.childPath() === ROADMAPS_PATH) return 'roadmaps';
    if (this.childPath() === BADGES_PATH) return 'badges';
    return 'map';
  });

  readonly tabs = computed(() => [
    { id: 'map', label: this.i18n.t('courseEditor.tabMap') },
    { id: 'guide', label: this.i18n.t('courseEditor.tabGuide') },
    { id: 'roadmaps', label: this.i18n.t('courseEditor.tabRoadmaps') },
    { id: 'badges', label: this.i18n.t('courseEditor.tabBadges') },
  ]);

  /** Path of each tab that lives in the address; the guide and its `?tab=` are the exception. */
  private static readonly TAB_PATHS: Record<Exclude<EditorTab, 'guide'>, string> = {
    map: 'map',
    roadmaps: ROADMAPS_PATH,
    badges: BADGES_PATH,
  };

  /**
   * Opens a tab. The guide's is kept in the address (`?tab=guia`), so a reload or a shared link
   * lands on it; the rest are child routes (`map`, `roadmaps`, `badges`).
   * @param id tab to open
   */
  selectTab(id: string): void {
    if (id === 'guide') {
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { tab: GUIDE_TAB_PARAM },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
      return;
    }
    const path = CourseEditorPageComponent.TAB_PATHS[id as Exclude<EditorTab, 'guide'>];
    if (!path) return;
    // Back to the primary roadmap's map from the roadmaps tab; a non-primary one stays open.
    const keepRoadmap = id === 'map' && this.childPath() !== ROADMAPS_PATH;
    void this.router.navigate([path], {
      relativeTo: this.route,
      queryParams: { tab: null, roadmap: keepRoadmap ? this.roadmapId() : null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  private currentChildPath(): string | undefined {
    return this.route.snapshot.firstChild?.routeConfig?.path;
  }

  /** The guide is only asked for once its tab is opened. */
  readonly guideOpened = computed(() => this.activeTab() === 'guide');

  /** The course's guide (T-69.2): name and look its teacher chose. */
  readonly mentorResource = rxResource({
    params: () => (this.guideOpened() && this.courseCohortId()) || undefined,
    stream: ({ params }) => this.mentors.fetch(params),
  });

  /**
   * What the course has saved. Null while it loads and when it cannot be read: showing Hernán's
   * defaults then would let the teacher save over a customised guide they never saw.
   */
  readonly mentor = computed<CourseMentor | null>(() => {
    if (this.mentorResource.isLoading() || this.mentorResource.error()) return null;
    return this.mentorResource.hasValue() ? this.mentorResource.value() : DEFAULT_COURSE_MENTOR;
  });

  readonly mentorSaving = signal(false);
  readonly mentorError = signal('');

  /**
   * Saves the guide. Only the course's owner professor, ADMIN or GESTOR can: anyone else gets a
   * message instead of a silent failure.
   * @param mentor name and look to save
   */
  saveMentor(mentor: CourseMentor): void {
    const id = this.courseCohortId();
    if (!id || this.mentorSaving()) return;
    this.mentorSaving.set(true);
    this.mentorError.set('');
    this.mentors.save(id, mentor).subscribe({
      next: saved => {
        this.mentorResource.set(saved);
        this.mentorSaving.set(false);
        this.toast.success(this.i18n.t('mentorEditor.saved'));
      },
      error: (error: unknown) => {
        this.mentorSaving.set(false);
        const status = roadmapFailureStatus(error);
        const key =
          status === 403
            ? 'errorForbidden'
            : status === 401
              ? 'errorSession'
              : status === 400 || status === 422
                ? 'errorValidation'
                : status === 429
                  ? 'errorLimited'
                  : status === 0
                    ? 'errorNetwork'
                    : status !== undefined && status >= 500
                      ? 'errorUnavailable'
                      : 'errorSave';
        this.mentorError.set(this.i18n.t('mentorEditor.' + key));
      },
    });
  }

  /** Course content in Courses, where the nodes of each unit are edited and the map is opened from. */
  courseLink(): string[] {
    return ['/courses', this.courseCohortId(), 'general'];
  }
}
