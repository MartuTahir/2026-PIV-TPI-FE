import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCard,
  GenericProgress,
  ViewMode,
} from '@2026-p4-fe/ui';

import { StudentCourse } from '../../data-access/student-courses.models';

/**
 * Student course card of "Mis Cursos".
 *
 * Presentational: renders the grid card (`Tarjeta`) or the compact row
 * (`Filas`) from the mock. Emits the picked course code; navigation stays
 * in the container. The `enterLabel` carries the appearance wording
 * (`Continuar cursada` sobrio / `Entrar al Mundo` arcade).
 */
@Component({
  selector: 'app-student-course-card',
  standalone: true,
  imports: [GenericBadge, GenericButton, GenericCard, GenericProgress],
  template: `
    @if (view() === 'list') {
      <generic-card padding="md">
        <article
          class="row-card"
          tabindex="0"
          role="button"
          [attr.aria-label]="'Abrir ' + course().name"
          (click)="opened.emit(course().code)"
          (keydown.enter)="opened.emit(course().code)"
          (keydown.space)="opened.emit(course().code); $event.preventDefault()"
        >
          <div class="row-titles">
            <h3 class="row-name">{{ course().name }}</h3>
            <span class="row-meta">{{ course().period }} · {{ course().teacher }}</span>
          </div>
          <div class="row-status">
            @if (course().pendingCount > 0) {
              <generic-badge tone="gold" size="sm">
                {{ pendingLabel(course().pendingCount) }}
              </generic-badge>
            } @else {
              <generic-badge tone="success" size="sm">Al día</generic-badge>
            }
          </div>
          <div class="row-gamify">
            <span class="row-level">NV {{ course().level }}</span>
            <span class="row-lives">{{ course().lives }}/3 vidas</span>
          </div>
          <div class="row-progress">
            <generic-progress
              [value]="course().completedPct"
              [max]="100"
              tone="primary"
              size="sm"
              [label]="'Progreso en ' + course().fullName"
              [showPercent]="true"
            />
          </div>
          <div class="row-action">
            <generic-button
              variant="primary"
              size="sm"
              type="button"
              tabindex="-1"
              (click)="opened.emit(course().code); $event.stopPropagation()"
            >
              {{ enterLabel() }}
            </generic-button>
          </div>
        </article>
      </generic-card>
    } @else {
      <generic-card padding="md">
        <article class="grid-card">
          <div class="grid-top">
            <span class="grid-period">{{ course().period }}</span>
            @if (course().pendingCount > 0) {
              <generic-badge tone="gold" size="sm">
                {{ pendingLabel(course().pendingCount) }}
              </generic-badge>
            } @else {
              <generic-badge tone="success" size="sm">Al día</generic-badge>
            }
          </div>
          <h3 class="grid-name" [title]="course().fullName">{{ course().fullName }}</h3>
          <p class="grid-teacher">{{ course().teacher }}</p>
          <div class="grid-stats">
            <span class="pct-text">{{ course().completedPct }}% completado</span>
            <span class="level-pill">NV {{ course().level }} · {{ course().lives }}/3 vidas</span>
          </div>
          <generic-progress
            [value]="course().completedPct"
            [max]="100"
            tone="primary"
            size="sm"
            [label]="'Progreso en ' + course().fullName"
            [showValue]="false"
            [showPercent]="false"
          />
          <div class="grid-foot">
            <generic-button
              variant="primary"
              size="sm"
              type="button"
              (click)="opened.emit(course().code)"
            >
              {{ enterLabel() }}
            </generic-button>
          </div>
        </article>
      </generic-card>
    }
  `,
  styles: `
    :host {
      display: block;
    }

    .grid-card {
      display: grid;
      gap: 0.5rem;
    }

    .grid-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
    }

    .grid-period {
      font-size: 0.75rem;
      color: var(--tpi-text-secondary);
    }

    .grid-name {
      margin: 0;
      font-size: 1rem;
      line-height: 1.3;
      overflow: hidden;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
    }

    .grid-teacher {
      margin: 0;
      font-size: 0.875rem;
      color: var(--tpi-text-secondary);
    }

    .grid-stats {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
      font-size: 0.875rem;
    }

    .pct-text {
      font-weight: 600;
    }

    .level-pill {
      font-size: 0.75rem;
      color: var(--tpi-text-secondary);
    }

    .grid-foot {
      display: flex;
      justify-content: flex-end;
      margin-top: 0.25rem;
    }

    .row-card {
      display: grid;
      grid-template-columns: minmax(0, 2fr) auto auto minmax(8rem, 1fr) auto;
      align-items: center;
      gap: 1rem;
      cursor: pointer;
    }

    .row-name {
      margin: 0;
      font-size: 1rem;
    }

    .row-meta {
      font-size: 0.875rem;
      color: var(--tpi-text-secondary);
    }

    .row-titles {
      display: grid;
      gap: 0.15rem;
      min-width: 0;
    }

    .row-level {
      font-size: 0.875rem;
      font-weight: 600;
    }

    .row-lives {
      font-size: 0.75rem;
      color: var(--tpi-text-secondary);
    }

    .row-gamify {
      display: grid;
      gap: 0.15rem;
      text-align: right;
    }

    @media (max-width: 48rem) {
      .row-card {
        grid-template-columns: minmax(0, 1fr) auto;
      }

      .row-gamify,
      .row-progress {
        display: none;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StudentCourseCardComponent {
  readonly course = input.required<StudentCourse>();
  readonly view = input<ViewMode>('cards');
  readonly enterLabel = input.required<string>();
  readonly opened = output<string>();

  pendingLabel(pendingCount: number): string {
    return pendingCount === 1 ? '1 pendiente' : `${pendingCount} pendientes`;
  }
}
