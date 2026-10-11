import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { GenericButton, GenericCard, ViewMode } from '@2026-p4-fe/ui';

import { StudentCourse } from '../../data-access/student-courses.models';

/**
 * Student course card of "Mis Cursos".
 *
 * Presentational: renders the grid card (`Tarjeta`) or the compact row
 * (`Filas`) from the mock. Emits the picked course cohort id; navigation
 * stays in the container. The `enterLabel` carries the appearance wording
 * (`Continuar cursada` sobrio / `Entrar al Mundo` arcade). The button is the
 * only interactive element in both layouts.
 */
@Component({
  selector: 'app-student-course-card',
  standalone: true,
  imports: [GenericButton, GenericCard],
  template: `
    @if (view() === 'list') {
      <generic-card padding="none">
        <article class="row-card">
          <div class="row-titles">
            <h3 class="row-name">{{ course().name }}</h3>
            <span class="row-meta">{{ course().period }}</span>
          </div>
          <div class="row-action">
            <generic-button
              variant="primary"
              size="sm"
              type="button"
              [ariaLabel]="enterLabel() + ': ' + course().name"
              (click)="opened.emit(course().id)"
            >
              {{ enterLabel() }}
              <span class="enter-arrow" aria-hidden="true">→</span>
            </generic-button>
          </div>
        </article>
      </generic-card>
    } @else {
      <generic-card padding="none">
        <article class="grid-card">
          <span class="grid-period">{{ course().period }}</span>
          <h3 class="grid-name" [title]="course().name">{{ course().name }}</h3>
          <div class="grid-foot">
            <generic-button
              variant="primary"
              size="sm"
              type="button"
              [block]="true"
              [ariaLabel]="enterLabel() + ': ' + course().name"
              (click)="opened.emit(course().id)"
            >
              {{ enterLabel() }}
              <span class="enter-arrow" aria-hidden="true">→</span>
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

    .grid-card,
    .row-card {
      padding: 1.25rem;
    }

    .grid-card {
      display: grid;
      gap: 0.75rem;
      border-top: var(--border-width) solid var(--tpi-primary);
    }

    .grid-period {
      font-size: var(--fs-micro);
      font-weight: 600;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: var(--tpi-text-secondary);
    }

    .grid-name {
      margin: 0;
      font-size: var(--fs-body);
      line-height: 1.3;
      overflow: hidden;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
    }

    .grid-foot {
      margin-top: 0.5rem;
    }

    .row-card {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      align-items: center;
      gap: 1rem;
      border-left: var(--border-width) solid var(--tpi-primary);
    }

    .row-name {
      margin: 0;
      font-size: var(--fs-body);
    }

    .row-meta {
      font-size: var(--fs-small);
      color: var(--tpi-text-secondary);
    }

    .row-titles {
      display: grid;
      gap: 0.15rem;
      min-width: 0;
    }

    .enter-arrow {
      display: inline-block;
    }

    @media (prefers-reduced-motion: no-preference) {
      generic-card {
        border-radius: var(--radius-card);
        transition:
          transform 0.18s var(--ease-out),
          box-shadow 0.18s var(--ease-out);
      }

      :host(:hover) generic-card {
        transform: translateY(-2px);
        box-shadow: var(--shadow-card);
      }

      .enter-arrow {
        transition: transform 0.18s var(--ease-out);
      }

      :host(:hover) .enter-arrow {
        transform: translateX(3px);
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
}
