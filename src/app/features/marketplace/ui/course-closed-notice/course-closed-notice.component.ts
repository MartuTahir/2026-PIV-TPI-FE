import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { GenericCallout } from '@2026-p4-fe/ui';

/** Who reads the notice: students buy, professors publish and edit. */
export type CourseClosedAudience = 'student' | 'professor';

const MESSAGES: Readonly<Record<CourseClosedAudience, string>> = {
  student:
    'La cursada terminó. Podés seguir viendo la vitrina y tus compras anteriores, pero ya no se pueden hacer compras nuevas.',
  professor:
    'La cursada terminó. El catálogo y las ventas quedan en solo lectura: no se pueden publicar ni editar ofertas.',
};

/**
 * Presentational notice shown when Courses archived the course, so its market is
 * read-only (US-1037). It says it in text, never only with a color or an icon, and
 * announces itself politely to assistive technology.
 */
@Component({
  selector: 'app-course-closed-notice',
  imports: [GenericCallout],
  template: `
    <div role="status">
      <generic-callout tone="gold" title="Curso cerrado">
        <p>{{ message() }}</p>
      </generic-callout>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CourseClosedNoticeComponent {
  readonly audience = input<CourseClosedAudience>('student');

  protected readonly message = computed(() => MESSAGES[this.audience()]);
}
