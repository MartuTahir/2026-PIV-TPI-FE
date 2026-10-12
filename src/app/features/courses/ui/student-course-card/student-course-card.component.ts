import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { GenericButton, GenericCard, ViewMode } from '@2026-p4-fe/ui';

import { CourseCardComponent } from '../../../../core/ui/course-card/course-card.component';
import { StudentCourse } from '../../data-access/student-courses.models';
import { ExternalGroupsPanelComponent } from '../../../notifications/ui/external-groups-panel/external-groups-panel.component';

/**
 * Student course card of "Mis Cursos".
 *
 * Presentational: renders the grid card (`Tarjeta`) or the compact row
 * (`Filas`) from the mock. Emits the picked course cohort id; navigation
 * stays in the container. The `enterLabel` carries the appearance wording
 * (`Continuar cursada` sobrio / `Entrar al Mundo` arcade). Join links for
 * Telegram and Discord appear under the card when that cohort has a group.
 */
@Component({
  selector: 'app-student-course-card',
  standalone: true,
  imports: [GenericButton, GenericCard, CourseCardComponent, ExternalGroupsPanelComponent],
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
          <app-external-groups-panel
            class="row-groups"
            [courseId]="course().id"
            [canConfigure]="false"
          />
        </article>
      </generic-card>
    } @else {
      <app-course-card
        [course]="course()"
        [enterLabel]="enterLabel()"
        [chat]="true"
        (opened)="opened.emit($event)"
        (chatOpened)="chatOpened.emit($event)"
      />
      <app-external-groups-panel
        class="grid-groups"
        [courseId]="course().id"
        [canConfigure]="false"
      />
    }
  `,
  styles: `
    :host {
      display: block;
    }

    .row-action {
      display: flex;
      justify-content: flex-end;
      gap: 0.5rem;
      margin-top: 0.25rem;
    }

    .row-card {
      padding: 1.25rem;
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      align-items: center;
      gap: 1rem;
      border-left: var(--border-width) solid var(--tpi-primary);
    }

    .row-groups {
      grid-column: 1 / -1;
    }

    .grid-groups {
      display: block;
      margin-top: 0.5rem;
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
  readonly chatOpened = output<string>();
}
