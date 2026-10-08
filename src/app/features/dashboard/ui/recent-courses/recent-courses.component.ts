import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterRenderEffect,
  effect,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

import { GenericButton, GenericCard, GenericEmptyState, GenericTitle } from '@2026-p4-fe/ui';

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
  imports: [GenericButton, GenericCard, GenericEmptyState, GenericTitle],
  template: `
    <section class="recent" aria-labelledby="recent-courses-heading">
      <div class="recent-head">
        <generic-title [level]="2" id="recent-courses-heading">Mis cursos activos</generic-title>
        <div class="recent-nav">
          <generic-button
            variant="ghost"
            size="sm"
            type="button"
            [iconOnly]="true"
            [disabled]="!canGoPrev()"
            ariaLabel="Cursos anteriores"
            title="Desplazar a la izquierda"
            (click)="scrollStep(-1)"
          >
            ‹
          </generic-button>
          <generic-button
            variant="ghost"
            size="sm"
            type="button"
            [iconOnly]="true"
            [disabled]="!canGoNext()"
            ariaLabel="Cursos siguientes"
            title="Desplazar a la derecha"
            (click)="scrollStep(1)"
          >
            ›
          </generic-button>
        </div>
      </div>

      @if (courses().length === 0) {
        <generic-empty-state
          title="Sin cursos activos"
          description="Todavía no estás inscripto en ningún curso activo."
        />
      } @else {
        <div #track class="recent-track" tabindex="0" (scroll)="onTrackScroll()">
          @for (course of courses(); track course.cohortId) {
            <generic-card padding="md">
              <article class="recent-card">
                @if (course.period) {
                  <span class="recent-period">{{ course.period }}</span>
                }
                <h3 class="recent-name" [title]="course.name">{{ course.name }}</h3>
                <div class="recent-foot">
                  <generic-button
                    variant="primary"
                    size="sm"
                    type="button"
                    [ariaLabel]="'Continuar cursada de ' + course.name"
                    (click)="opened.emit(course.cohortId)"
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

    .recent-foot {
      display: flex;
      justify-content: flex-end;
      margin-top: 0.25rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RecentCoursesComponent {
  readonly courses = input.required<readonly RecentCourseCard[]>();
  readonly opened = output<string>();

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
