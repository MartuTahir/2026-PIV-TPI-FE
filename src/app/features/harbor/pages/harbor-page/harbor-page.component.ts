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
import { RouterLink } from '@angular/router';

import {
  GenericButton,
  GenericCallout,
  GenericSegmented,
  GenericSegmentedOption,
  GenericSpinner,
  GenericText,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { AtmosphereMode, Harbor3dService } from '../../data-access/harbor-3d.service';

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
 * Harbor 3D World stage component.
 * Mounts the WebGL scene, sky canvas, loading/error states, and time-of-day switcher.
 */
@Component({
  selector: 'app-harbor-page',
  standalone: true,
  imports: [
    RouterLink,
    TPipe,
    GenericButton,
    GenericCallout,
    GenericSegmented,
    GenericSpinner,
    GenericText,
    GenericTitle,
  ],
  template: `
    <section class="harbor" [attr.aria-label]="'courses.harbor.title' | t">
      <header class="harbor-head">
        <div class="harbor-title-group">
          <generic-title [level]="1">{{ 'courses.harbor.title' | t }}</generic-title>
          <generic-text [muted]="true">
            {{ 'courses.harbor.subtitle' | t }}
            @if (cohortId()) {
              <span class="opacity-75">({{ cohortId() }})</span>
            }
          </generic-text>
        </div>
        <generic-button
          variant="ghost"
          size="sm"
          [routerLink]="['/courses', cohortId()]"
          class="harbor-back-btn text-xs"
        >
          ← {{ 'courses.harbor.backToCourse' | t }}
        </generic-button>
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
            <generic-spinner size="lg" />
            <span class="text-xs text-[var(--tpi-text-secondary)] font-medium">
              {{ 'courses.harbor.loading' | t }}
            </span>
          </div>
        }

        @if (error3d(); as err) {
          <div class="harbor-overlay">
            <div class="max-w-md p-4">
              <generic-callout tone="danger" [title]="'courses.harbor.errorTitle' | t">
                <p class="text-xs mb-3">{{ err }}</p>
                <generic-button variant="primary" size="sm" (click)="retryInit()">
                  {{ 'courses.harbor.retry' | t }}
                </generic-button>
              </generic-callout>
            </div>
          </div>
        }

        @if (!loading3d() && !error3d()) {
          <div class="harbor-tod-picker">
            <generic-segmented
              size="sm"
              [label]="'courses.harbor.todAria' | t"
              [options]="todOptions()"
              [value]="dayMoment()"
              (valueChange)="onTodChange($event)"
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
    .harbor-tod-picker {
      position: absolute;
      top: var(--tpi-space-4, 1rem);
      left: var(--tpi-space-4, 1rem);
      z-index: 20;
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
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HarborPageComponent implements AfterViewInit, OnDestroy {
  /** Cohort id bound from route param `:cohortId`. */
  readonly cohortId = input<string>();

  private readonly harbor3d = inject(Harbor3dService);
  private readonly i18n = inject(I18nPort);

  private readonly skyCanvas = viewChild.required<ElementRef<HTMLCanvasElement>>('skyCanvas');
  private readonly sceneCanvas = viewChild.required<ElementRef<HTMLCanvasElement>>('sceneCanvas');

  /** 3D initialization loading state. */
  readonly loading3d = signal(true);

  /** 3D initialization error message if WebGL or asset loading fails. */
  readonly error3d = signal<string | null>(null);

  /** Current time of day (`day` | `sunset` | `night`). */
  readonly dayMoment = signal<AtmosphereMode>(readInitialMoment());

  /** Translated options for the GenericSegmented control. */
  readonly todOptions = computed<GenericSegmentedOption[]>(() => {
    this.i18n.lang();
    return [
      { value: 'day', label: '☀️ ' + this.i18n.t('courses.harbor.day') },
      { value: 'sunset', label: '🌅 ' + this.i18n.t('courses.harbor.sunset') },
      { value: 'night', label: '🌙 ' + this.i18n.t('courses.harbor.night') },
    ];
  });

  ngAfterViewInit(): void {
    this.bootHarbor();
  }

  ngOnDestroy(): void {
    this.harbor3d.destroy();
  }

  protected retryInit(): void {
    this.bootHarbor();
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

  private bootHarbor(): void {
    this.loading3d.set(true);
    this.error3d.set(null);

    const sky = this.skyCanvas().nativeElement;
    const scene = this.sceneCanvas().nativeElement;

    void this.harbor3d
      .init(scene, {}, sky)
      .then(() => {
        this.loading3d.set(false);
        this.harbor3d.setAtmosphere(this.dayMoment());
      })
      .catch(() => {
        this.loading3d.set(false);
        this.error3d.set(this.i18n.t('courses.harbor.errorInit'));
      });
  }
}
