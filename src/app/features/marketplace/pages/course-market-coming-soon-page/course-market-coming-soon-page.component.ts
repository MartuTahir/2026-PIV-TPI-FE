import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { GenericButton, GenericEmptyState } from '@2026-p4-fe/ui';

import { cohortDisplayName } from '../../../courses/data-access/cohort-settings.models';
import { CourseMarketContextService } from '../../data-access/course-market-context.service';
import { CourseMarketHeaderComponent } from '../../ui/course-market-header';

/**
 * Section of the course market whose backend does not exist yet (auctions,
 * collaborative goals). Keeps the hub header and says the section is coming,
 * without mock data. The route data sets the section copy.
 */
@Component({
  selector: 'app-course-market-coming-soon-page',
  standalone: true,
  imports: [RouterLink, GenericButton, GenericEmptyState, CourseMarketHeaderComponent],
  template: `
    <section class="course-market-page">
      <app-course-market-header [courseId]="courseId()" [courseName]="courseName()" />

      <generic-empty-state [title]="titleText()" [description]="descriptionText()">
        <generic-button
          action
          variant="gold"
          size="sm"
          [routerLink]="['/marketplace/course', courseId()]"
        >
          Ir a la vitrina
        </generic-button>
      </generic-empty-state>
    </section>
  `,
  styles: `
    :host {
      display: block;
      min-height: 100%;
      background: var(--bg-app);
    }

    .course-market-page {
      display: grid;
      gap: 1.25rem;
      max-width: 96rem;
      padding: 1.5rem;
      margin: 0 auto;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CourseMarketComingSoonPageComponent {
  private readonly context = inject(CourseMarketContextService);

  readonly courseId = input.required<string>();

  /** Section title from the route data; see the picker page for the fallback reason. */
  readonly title = input<string>();

  /** Section description from the route data. */
  readonly description = input<string>();

  readonly titleText = computed(() => this.title() ?? 'Próximamente en este curso');

  readonly descriptionText = computed(
    () => this.description() ?? 'Esta sección del mercado todavía no está disponible.',
  );

  private readonly cohort = this.context.cohortResource(() => this.courseId());

  readonly courseName = computed(() => {
    const cohort = this.cohort.hasValue() ? this.cohort.value() : undefined;
    return cohort ? cohortDisplayName(cohort) : null;
  });
}
