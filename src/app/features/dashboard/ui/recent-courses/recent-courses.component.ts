import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCard,
  GenericEmptyState,
  GenericProgress,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { RecentCourseCard } from '../../data-access/dashboard-home.models';

/**
 * Recently accessed courses carousel of the student home.
 *
 * Presentational: renders one panoramic row of course cards with
 * previous/next controls (mock `recent-courses-track`). Emits the picked
 * course code; navigation stays in the container.
 */
@Component({
  selector: 'app-recent-courses',
  standalone: true,
  imports: [
    GenericBadge,
    GenericButton,
    GenericCard,
    GenericEmptyState,
    GenericProgress,
    GenericTitle,
  ],
  template: `
    <section class="recent" aria-labelledby="recent-courses-heading">
      <div class="recent-head">
        <generic-title [level]="2" id="recent-courses-heading">
          Cursos a los que se ha accedido recientemente
        </generic-title>
        <div class="recent-nav">
          <generic-button
            variant="ghost"
            size="sm"
            type="button"
            [disabled]="!canGoPrev()"
            aria-label="Cursos anteriores"
            title="Desplazar a la izquierda"
            (click)="scrollStep(-1)"
          >
            ‹
          </generic-button>
          <generic-button
            variant="ghost"
            size="sm"
            type="button"
            [disabled]="!canGoNext()"
            aria-label="Cursos siguientes"
            title="Desplazar a la derecha"
            (click)="scrollStep(1)"
          >
            ›
          </generic-button>
        </div>
      </div>

      @if (courses().length === 0) {
        <generic-empty-state
          title="Sin cursos recientes"
          description="Todavía no accediste a ningún curso en este período."
        />
      } @else {
        <div #track class="recent-track" tabindex="0" (scroll)="onTrackScroll()">
          @for (course of courses(); track course.code) {
            <generic-card padding="md">
              <article class="recent-card">
                <div class="recent-card-top">
                  <span class="recent-period">{{ course.period }}</span>
                  @if (course.pendingCount > 0) {
                    <generic-badge tone="gold" size="sm">
                      {{ pendingLabel(course.pendingCount) }}
                    </generic-badge>
                  } @else {
                    <generic-badge tone="success" size="sm">Al día</generic-badge>
                  }
                </div>
                <h3 class="recent-name" [title]="course.fullName">{{ course.fullName }}</h3>
                <p class="recent-teacher">{{ course.teacher }}</p>
                <generic-progress
                  [value]="course.completedPct"
                  [max]="100"
                  tone="primary"
                  size="sm"
                  [label]="'Progreso en ' + course.fullName"
                  [showPercent]="true"
                />
                <div class="recent-foot">
                  <generic-button
                    variant="primary"
                    size="sm"
                    type="button"
                    (click)="opened.emit(course.code)"
                  >
                    Continuar cursada
                  </generic-button>
                </div>
              </article>
            </generic-card>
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

    .recent-track {
      display: grid;
      grid-auto-flow: column;
      grid-auto-columns: minmax(16rem, 20rem);
      gap: 1rem;
      overflow-x: auto;
      padding-bottom: 0.5rem;
      scroll-snap-type: x mandatory;
    }

    .recent-card {
      display: grid;
      gap: 0.5rem;
      scroll-snap-align: start;
    }

    .recent-card-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
    }

    .recent-period {
      font-size: 0.75rem;
      color: var(--tpi-text-secondary);
    }

    .recent-name {
      margin: 0;
      font-size: 1rem;
      line-height: 1.3;
      overflow: hidden;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
    }

    .recent-teacher {
      margin: 0;
      font-size: 0.875rem;
      color: var(--tpi-text-secondary);
    }

    .recent-foot {
      display: flex;
      justify-content: flex-end;
      margin-top: 0.25rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RecentCoursesComponent implements AfterViewInit {
  readonly courses = input.required<readonly RecentCourseCard[]>();
  readonly opened = output<string>();

  private readonly track = viewChild<ElementRef<HTMLElement>>('track');
  readonly canGoPrev = signal(false);
  readonly canGoNext = signal(false);

  ngAfterViewInit(): void {
    this.updateNavButtons();
  }

  pendingLabel(pendingCount: number): string {
    return pendingCount === 1 ? '1 pendiente' : `${pendingCount} pendientes`;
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
