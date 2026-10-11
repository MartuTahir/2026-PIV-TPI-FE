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
      <generic-card padding="md">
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
            </generic-button>
            <generic-button
              variant="secondary"
              size="sm"
              type="button"
              [ariaLabel]="'Chat del curso: ' + course().name"
              (click)="chatOpened.emit(course().id)"
            >
              Chat
            </generic-button>
          </div>
        </article>
      </generic-card>
    } @else {
      <generic-card padding="md">
        <article class="grid-card">
          <span class="grid-period">{{ course().period }}</span>
          <h3 class="grid-name" [title]="course().name">{{ course().name }}</h3>
          <div class="grid-foot">
            <generic-button
              variant="primary"
              size="sm"
              type="button"
              [ariaLabel]="enterLabel() + ': ' + course().name"
              (click)="opened.emit(course().id)"
            >
              {{ enterLabel() }}
            </generic-button>
            <generic-button
              variant="secondary"
              size="sm"
              type="button"
              [ariaLabel]="'Chat del curso: ' + course().name"
              (click)="chatOpened.emit(course().id)"
            >
              Chat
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

    .grid-foot,
    .row-action {
      display: flex;
      justify-content: flex-end;
      gap: 0.5rem;
      margin-top: 0.25rem;
    }

    .row-card {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      align-items: center;
      gap: 1rem;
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
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StudentCourseCardComponent {
  readonly course = input.required<StudentCourse>();
  readonly view = input<ViewMode>('cards');
  readonly enterLabel = input.required<string>();
  readonly opened = output<string>();
  readonly chatOpened = output<string>();
}
