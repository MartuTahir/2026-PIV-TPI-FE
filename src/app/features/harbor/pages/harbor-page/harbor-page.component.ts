import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';

import {
  GenericButton,
  GenericCallout,
  GenericSegmented,
  GenericSegmentedOption,
  GenericSpinner,
  GenericText,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { AuthService } from '../../../../core/auth/auth.service';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { BackLinkComponent } from '../../../../shared/ui/back-link/back-link.component';
import { CourseBalance } from '../../../accounting/data-access/accounting.models';
import { AccountingService } from '../../../accounting/data-access/accounting.service';
import { CohortFacade } from '../../../courses/data-access/cohort.facade';
import {
  StudentCourse,
  toStudentCourse,
} from '../../../courses/data-access/student-courses.models';
import { sanitizeModularConfig, type AvatarModularConfig } from '../../data-access/avatar-config';
import { AvatarModularService } from '../../data-access/avatar-modular.service';
import {
  AtmosphereMode,
  Harbor3dService,
  type HudCategory,
} from '../../data-access/harbor-3d.service';
import { HarborAvatarHudComponent } from '../../ui/harbor-avatar-hud/harbor-avatar-hud.component';
import { HarborCourseSidebarComponent } from '../../ui/harbor-course-sidebar/harbor-course-sidebar.component';

const TOD_STORAGE_KEY = 'harbor_tod_preference';

function readInitialMoment(): AtmosphereMode {
  if (typeof window === 'undefined') return 'day';
  try {
    const stored = localStorage.getItem(TOD_STORAGE_KEY);
    if (stored === 'day' || stored === 'sunset' || stored === 'night') return stored;
  } catch {
    // Storage unavailable: fall through to clock-based default.
  }
  const hour = new Date().getHours();
  if (hour >= 6 && hour < 17) return 'day';
  if (hour >= 17 && hour < 20) return 'sunset';
  return 'night';
}

/**
 * Harbor 3D World stage container component with avatar HUD customization and course sidebar.
 */
@Component({
  selector: 'app-harbor-page',
  standalone: true,
  imports: [
    TPipe,
    BackLinkComponent,
    GenericButton,
    GenericCallout,
    GenericSegmented,
    GenericSpinner,
    GenericText,
    GenericTitle,
    HarborAvatarHudComponent,
    HarborCourseSidebarComponent,
  ],
  template: `
    <section class="harbor" [attr.aria-label]="'courses.harbor.title' | t">
      <header class="harbor-head">
        <div class="harbor-title-group">
          <generic-title [level]="1">{{ 'courses.harbor.title' | t }}</generic-title>
          <generic-text [muted]="true">
            {{ 'courses.harbor.subtitle' | t }}
          </generic-text>
        </div>
        <app-back-link
          class="harbor-back-btn"
          [to]="cohortId() ? ['/courses', cohortId()] : ['/courses']"
          [label]="
            (cohortId() ? 'courses.harbor.backToCourse' : 'courses.harbor.backToCourses') | t
          "
        />
      </header>

      <div class="harbor-stage">
        <canvas #skyCanvas class="harbor-sky" aria-hidden="true"></canvas>
        <canvas
          #sceneCanvas
          class="harbor-scene"
          role="img"
          [attr.aria-label]="'courses.harbor.sceneAria' | t"
        ></canvas>

        @if (loading3d()) {
          <div class="harbor-overlay" aria-live="polite">
            <generic-spinner size="lg" [label]="'courses.harbor.loading' | t" />
            <span class="harbor-overlay-label" aria-hidden="true">
              {{ 'courses.harbor.loading' | t }}
            </span>
          </div>
        }

        @if (error3d(); as err) {
          <div class="harbor-overlay">
            <div class="harbor-error-box">
              <generic-callout tone="danger" [title]="'courses.harbor.errorTitle' | t">
                <p class="harbor-error-msg">{{ err }}</p>
                <generic-button variant="primary" size="sm" (click)="retryInit()">
                  {{ 'courses.harbor.retry' | t }}
                </generic-button>
              </generic-callout>
            </div>
          </div>
        }

        @if (!loading3d() && !error3d()) {
          <div class="harbor-controls" [class.is-editing]="editorMode()">
            @if (!editorMode()) {
              <generic-button
                class="harbor-avatar-btn"
                variant="secondary"
                size="sm"
                (click)="openAvatarEditor()"
              >
                <span aria-hidden="true">✨</span>
                <span>{{ 'courses.harbor.editAvatar' | t }}</span>
              </generic-button>
            }

            <div class="harbor-tod-picker" [class.is-editing]="editorMode()">
              <generic-segmented
                size="sm"
                [label]="'courses.harbor.todAria' | t"
                [options]="todOptions()"
                [value]="dayMoment()"
                (valueChange)="onTodChange($event)"
              />
            </div>
          </div>

          @if (editorMode() && avatarConfig(); as cfg) {
            <app-harbor-avatar-hud
              [config]="cfg"
              (configChange)="onConfigChange($event)"
              (categoryFocus)="onCategoryFocus($event)"
              (closed)="closeAvatarEditor()"
            />
          }

          <div #sidebarDock class="harbor-sidebar-dock">
            <app-harbor-course-sidebar
              [courses]="courses()"
              [cohortId]="cohortId() ?? ''"
              [isLoading]="isLoadingCourses()"
              [hasError]="coursesError()"
              [editorHidden]="editorMode()"
              (courseOpened)="openCourse($event)"
              (retryRequested)="reloadCourses()"
            />
          </div>
        }
      </div>
    </section>
  `,
  styles: `
    .harbor {
      display: flex;
      flex-direction: column;
      min-height: 100dvh;
      background: var(--tpi-bg);
      color: var(--tpi-text);
    }
    .harbor-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--tpi-space-4, 1rem);
      padding: var(--tpi-space-4, 1rem) var(--tpi-space-5, 1.25rem);
      border-bottom: var(--border-width, 1px) solid var(--tpi-border);
    }
    .harbor-title-group {
      min-width: 0;
      flex: 1;
    }
    .harbor-back-btn {
      flex-shrink: 0;
      white-space: nowrap;
    }
    .harbor-stage {
      position: relative;
      flex: 1;
      min-height: 60dvh;
      overflow: hidden;
      background: var(--tpi-secondary);
    }
    .harbor-sky,
    .harbor-scene {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      display: block;
    }
    .harbor-overlay {
      position: absolute;
      inset: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: var(--tpi-space-3, 0.75rem);
      background: color-mix(in srgb, var(--tpi-bg) 80%, transparent);
      z-index: 30;
      backdrop-filter: blur(4px);
    }
    .harbor-overlay-label {
      font-size: var(--fs-micro);
      font-weight: 500;
      color: var(--tpi-text-secondary);
    }
    .harbor-error-box {
      max-width: 28rem;
      padding: var(--tpi-space-4, 1rem);
    }
    .harbor-error-msg {
      margin: 0 0 var(--tpi-space-3, 0.75rem);
      font-size: var(--fs-micro);
    }
    .harbor-controls {
      position: absolute;
      top: var(--tpi-space-4, 1rem);
      left: var(--tpi-space-4, 1rem);
      z-index: 20;
      display: flex;
      align-items: center;
      gap: var(--tpi-space-3, 0.75rem);
    }
    .harbor-controls.is-editing {
      left: 50%;
      transform: translateX(-50%);
      z-index: 35;
    }
    .harbor-sidebar-dock {
      position: absolute;
      top: 0;
      right: 0;
      z-index: 10;
      height: 100%;
      width: 100%;
      pointer-events: none;
    }
    .harbor-sidebar-dock app-harbor-course-sidebar {
      display: block;
      height: 100%;
      pointer-events: auto;
    }
    @media (min-width: 640px) {
      .harbor-sidebar-dock {
        width: 357px;
      }
    }
    @media (min-width: 768px) {
      .harbor-sidebar-dock {
        width: 391px;
      }
    }
    @media (min-width: 1280px) {
      .harbor-sidebar-dock {
        width: 416px;
      }
    }
    @media (max-width: 639px) {
      .harbor-head {
        padding: var(--tpi-space-2, 0.5rem) var(--tpi-space-3, 0.75rem);
        gap: var(--tpi-space-2, 0.5rem);
      }
      .harbor-title-group generic-text {
        display: -webkit-box;
        -webkit-line-clamp: 1;
        -webkit-box-orient: vertical;
        overflow: hidden;
      }
      .harbor-controls {
        top: var(--tpi-space-2, 0.5rem);
        left: var(--tpi-space-2, 0.5rem);
        gap: var(--tpi-space-2, 0.5rem);
        flex-direction: column;
        align-items: flex-start;
      }
      .harbor-controls.is-editing {
        top: 4.1rem;
        left: 50%;
        transform: translateX(-50%);
        align-items: center;
      }
      .harbor-sidebar-dock {
        top: auto;
        bottom: 0;
        left: 0;
        right: 0;
        width: 100%;
        height: auto;
        max-height: 70dvh;
        z-index: 25;
        pointer-events: none;
      }
      .harbor-sidebar-dock app-harbor-course-sidebar {
        height: auto;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HarborPageComponent implements AfterViewInit, OnDestroy {
  /** Optional cohort id bound from route param `:cohortId`. */
  readonly cohortId = input<string | undefined>(undefined);

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly harbor3d = inject(Harbor3dService);
  private readonly avatars = inject(AvatarModularService);
  private readonly facade = inject(CohortFacade);
  private readonly accounting = inject(AccountingService);
  private readonly auth = inject(AuthService);
  private readonly i18n = inject(I18nPort);

  private readonly skyCanvas = viewChild.required<ElementRef<HTMLCanvasElement>>('skyCanvas');
  private readonly sceneCanvas = viewChild.required<ElementRef<HTMLCanvasElement>>('sceneCanvas');
  private readonly sidebarDock = viewChild<ElementRef<HTMLElement>>('sidebarDock');

  constructor() {
    this.facade.pageSize.set(100);
    this.facade.setTab('ALL');
  }

  /** True while student cohorts are loading. */
  readonly isLoadingCourses = this.facade.isLoading;

  /** True when loading student cohorts failed. */
  readonly coursesError = computed(() => Boolean(this.facade.error()));

  /** Enrolled student courses mapped from active/archived cohorts and accounting ledger. */
  readonly courses = computed<StudentCourse[]>(() => {
    const cohorts = this.facade.cohorts();
    const accountingData = this.accounting.userAccounting.value();
    const courseAccountingMap = new Map<string, CourseBalance>();
    accountingData?.courses.forEach(c => {
      courseAccountingMap.set(c.courseId, c);
    });

    const currentUser = this.auth.currentUser();

    const mapped = cohorts
      .filter(cohort => cohort.status === 'ACTIVE' || cohort.status === 'ARCHIVED')
      .map(cohort => {
        const acc = courseAccountingMap.get(cohort.id);
        return toStudentCourse(cohort, acc, undefined, undefined, currentUser);
      });

    const activeId = this.cohortId();
    if (!activeId) return mapped;
    return [...mapped].sort((a, b) => (a.id === activeId ? -1 : b.id === activeId ? 1 : 0));
  });

  /** 3D initialization loading state. */
  readonly loading3d = signal(true);

  /** 3D initialization error message if WebGL or asset loading fails. */
  readonly error3d = signal<string | null>(null);

  /** Avatar editor overlay open. */
  readonly editorMode = signal(false);

  /** Current time of day (`day` | `sunset` | `night`). */
  readonly dayMoment = signal<AtmosphereMode>(readInitialMoment());

  /** Active modular avatar config. */
  readonly avatarConfig = signal<AvatarModularConfig>(
    this.avatars.read() ?? sanitizeModularConfig(null),
  );

  /** Translated options for the GenericSegmented control. */
  readonly todOptions = computed<GenericSegmentedOption[]>(() => {
    this.i18n.lang();
    return [
      { value: 'day', label: '☀️ ' + this.i18n.t('courses.harbor.day') },
      { value: 'sunset', label: '🌅 ' + this.i18n.t('courses.harbor.sunset') },
      { value: 'night', label: '🌙 ' + this.i18n.t('courses.harbor.night') },
    ];
  });

  private readonly onWindowResize = (): void => {
    this.setSidebarWidth();
  };

  ngAfterViewInit(): void {
    if (typeof window !== 'undefined') {
      window.addEventListener('resize', this.onWindowResize);
    }
    void this.loadAvatarAndBoot();
  }

  ngOnDestroy(): void {
    if (typeof window !== 'undefined') {
      window.removeEventListener('resize', this.onWindowResize);
    }
    this.avatars.flush();
    this.harbor3d.destroy();
  }

  protected reloadCourses(): void {
    this.facade.reload();
  }

  protected openCourse(cohortId: string): void {
    void this.router.navigate(['/roadmap/play', cohortId]);
  }

  protected retryInit(): void {
    this.bootHarbor();
  }

  protected openAvatarEditor(): void {
    this.editorMode.set(true);
    this.setSidebarWidth();
    this.harbor3d.startAvatarEditor();
  }

  protected closeAvatarEditor(): void {
    this.editorMode.set(false);
    this.setSidebarWidth();
    this.harbor3d.endAvatarEditor();
    this.avatars.flush();
  }

  protected onTodChange(val: string): void {
    if (val === 'day' || val === 'sunset' || val === 'night') {
      this.setDayMoment(val);
    }
  }

  protected setDayMoment(mode: AtmosphereMode): void {
    this.dayMoment.set(mode);
    try {
      localStorage.setItem(TOD_STORAGE_KEY, mode);
    } catch {
      // Storage unavailable: the change still applies to this session.
    }
    this.harbor3d.setAtmosphere(mode);
  }

  protected onConfigChange(newConfig: AvatarModularConfig): void {
    this.avatars.save(newConfig);
    this.avatarConfig.set(newConfig);
    void this.harbor3d.updateLiveAvatar(newConfig);
  }

  protected onCategoryFocus(cat: HudCategory): void {
    this.harbor3d.focusCamera(cat);
  }

  /**
   * Loads the student's global avatar before the 3D stage reads it, so the harbor always starts
   * with the same character as every course and device.
   */
  private async loadAvatarAndBoot(): Promise<void> {
    this.loading3d.set(true);
    await this.avatars.load();
    this.avatarConfig.set(this.avatars.read() ?? sanitizeModularConfig(null));
    this.bootHarbor();
  }

  private bootHarbor(): void {
    this.loading3d.set(true);
    this.error3d.set(null);

    const sky = this.skyCanvas().nativeElement;
    const scene = this.sceneCanvas().nativeElement;

    void this.harbor3d
      .init(scene, { onPlayerClick: () => this.openAvatarEditor() }, sky)
      .then(() => {
        this.loading3d.set(false);
        this.harbor3d.setAtmosphere(this.dayMoment());
        if (this.route.snapshot.queryParamMap.get('editor') === 'true') {
          this.openAvatarEditor();
        } else {
          this.setSidebarWidth();
          if (typeof requestAnimationFrame === 'function') {
            requestAnimationFrame(() => this.setSidebarWidth());
          }
        }
      })
      .catch(() => {
        this.loading3d.set(false);
        this.error3d.set(this.i18n.t('courses.harbor.errorInit'));
      });
  }

  /** Keeps the 3D framing clear of the course dock: hidden in editor mode or on small screens. */
  private setSidebarWidth(): void {
    if (typeof window === 'undefined') return;
    if (this.editorMode()) {
      this.harbor3d.setSidebarWidth(0);
      return;
    }
    if (window.innerWidth < 640) {
      this.harbor3d.setSidebarWidth(0);
      return;
    }
    const measuredWidth = this.sidebarDock()?.nativeElement.offsetWidth ?? 0;
    const fallbackWidth = window.innerWidth >= 1280 ? 416 : window.innerWidth >= 768 ? 391 : 357;
    this.harbor3d.setSidebarWidth(measuredWidth > 0 ? measuredWidth : fallbackWidth);
  }
}
