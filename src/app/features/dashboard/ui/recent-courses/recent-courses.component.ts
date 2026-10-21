import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterRenderEffect,
  computed,
  effect,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

import { GenericButton, GenericEmptyState, GenericIcon, GenericTitle } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import {
  CourseCardComponent,
  CourseCardData,
} from '../../../../core/ui/course-card/course-card.component';
import { RecentCourseCard } from '../../data-access/dashboard-home.models';

/**
 * Course carousel of the student home.
 *
 * Presentational: renders one panoramic row of course cards with
 * previous/next controls (mock `recent-courses-track`). Emits the picked
 * cohort id; navigation stays in the container.
 */
@Component({
  selector: 'app-recent-courses',
  standalone: true,
  imports: [
    GenericButton,
    GenericEmptyState,
    GenericIcon,
    GenericTitle,
    CourseCardComponent,
    TPipe,
  ],
  template: `
    <section class="recent" aria-labelledby="recent-courses-heading">
      <div class="recent-head">
        <generic-title [level]="3" id="recent-courses-heading">
          {{ 'dashboard.recentCourses.title' | t }}
        </generic-title>
        <div class="recent-nav">
          <generic-button
            variant="ghost"
            size="sm"
            type="button"
            [iconOnly]="true"
            [disabled]="!canGoPrev()"
            [ariaLabel]="'dashboard.recentCourses.prev' | t"
            [title]="'dashboard.recentCourses.scrollLeft' | t"
            (click)="scrollStep(-1)"
          >
            <generic-icon class="recent-nav-prev" name="chevron" [size]="16" />
          </generic-button>
          <generic-button
            variant="ghost"
            size="sm"
            type="button"
            [iconOnly]="true"
            [disabled]="!canGoNext()"
            [ariaLabel]="'dashboard.recentCourses.next' | t"
            [title]="'dashboard.recentCourses.scrollRight' | t"
            (click)="scrollStep(1)"
          >
            <generic-icon name="chevron" [size]="16" />
          </generic-button>
        </div>
      </div>

      @if (courses().length === 0) {
        <generic-empty-state
          [title]="'dashboard.recentCourses.emptyTitle' | t"
          [description]="'dashboard.recentCourses.emptyDescription' | t"
        />
      } @else {
        <div
          #track
          class="recent-track"
          [class.compact]="courses().length < 4"
          tabindex="0"
          (scroll)="onTrackScroll()"
        >
          @for (course of cards(); track course.id) {
            <app-course-card
              class="recent-card"
              [course]="course"
              [enterLabel]="'dashboard.recentCourses.continue' | t"
              (opened)="opened.emit($event)"
              (openRoadmap)="openRoadmap.emit($event)"
            />
          }
        </div>
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
    }

    .recent-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      margin-bottom: 0.75rem;
    }

    .recent-nav {
      display: flex;
      gap: 0.5rem;
      flex-shrink: 0;
    }

    /* The kit chevron points right; the previous button turns it around. */
    .recent-nav-prev {
      transform: rotate(180deg);
    }

    .recent-track {
      --recent-cols: 4;
      --recent-gap: 1rem;
      display: grid;
      grid-auto-flow: column;
      grid-auto-columns: calc(
        (100% - (var(--recent-cols) - 1) * var(--recent-gap)) / var(--recent-cols)
      );
      gap: var(--recent-gap);
      overflow-x: auto;
      padding-bottom: 0.5rem;
      scroll-snap-type: x mandatory;
    }

    .recent-track.compact {
      grid-auto-columns: minmax(0, 1fr);
    }

    @media (width <= 1200px) {
      .recent-track {
        --recent-cols: 3;
      }
    }

    @media (width <= 900px) {
      .recent-track {
        --recent-cols: 2;
      }
    }

    @media (width <= 560px) {
      .recent-track {
        --recent-cols: 1;
      }

      .recent-track.compact {
        grid-auto-columns: 100%;
      }
    }

    .recent-card {
      min-width: 0;
      scroll-snap-align: start;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RecentCoursesComponent {
  readonly courses = input.required<readonly RecentCourseCard[]>();
  readonly opened = output<string>();
  /** The student opens a course in Adventure Mode (the 3D roadmap). */
  readonly openRoadmap = output<string>();

  protected readonly cards = computed<CourseCardData[]>(() =>
    this.courses().map(course => ({ ...course, id: course.cohortId })),
  );

  private readonly track = viewChild<ElementRef<HTMLElement>>('track');
  readonly canGoPrev = signal(false);
  readonly canGoNext = signal(false);

  constructor() {
    // The track only exists once there are courses, which can arrive after the
    // first render (API response): recompute the buttons after the render that
    // follows any change of the list or of the track itself.
    afterRenderEffect(() => {
      this.courses();
      this.track();
      this.updateNavButtons();
    });

    // Narrowing or widening the window can make the cards start or stop overflowing.
    effect(onCleanup => {
      const track = this.track()?.nativeElement;
      if (!track || typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver(() => this.updateNavButtons());
      observer.observe(track);
      onCleanup(() => observer.disconnect());
    });
  }

  scrollStep(direction: 1 | -1): void {
    const track = this.track()?.nativeElement;
    if (!track) return;
    const firstCard = track.querySelector('.recent-card');
    const gap = 16;
    const step = (firstCard?.clientWidth ?? 280) + gap;
    track.scrollBy({ left: direction * step, behavior: 'smooth' });
  }

  onTrackScroll(): void {
    this.updateNavButtons();
  }

  private updateNavButtons(): void {
    const track = this.track()?.nativeElement;
    if (!track) {
      this.canGoPrev.set(false);
      this.canGoNext.set(false);
      return;
    }
    const maxScroll = track.scrollWidth - track.clientWidth;
    if (maxScroll <= 4) {
      this.canGoPrev.set(false);
      this.canGoNext.set(false);
      return;
    }
    this.canGoPrev.set(track.scrollLeft > 4);
    this.canGoNext.set(track.scrollLeft < maxScroll - 4);
  }
}
