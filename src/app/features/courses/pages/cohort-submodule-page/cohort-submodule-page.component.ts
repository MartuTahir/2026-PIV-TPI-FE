import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router } from '@angular/router';

import { GenericButton, GenericEmptyState } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';

/**
 * Child page for cohort submodules (Roster, Pending Requests, Attendance, Grades, Settings)
 * rendered within the persistent professor cohort layout.
 */
@Component({
  selector: 'app-cohort-submodule-page',
  standalone: true,
  imports: [GenericEmptyState, GenericButton, TPipe],
  template: `
    <section class="submodule-container" [attr.aria-label]="title() | t">
      <generic-empty-state [title]="title() | t" [description]="resolvedDescription()" />

      <div class="actions-row">
        <generic-button
          variant="ghost"
          size="sm"
          [attr.aria-label]="'courses.submodule.backAria' | t"
          (click)="goBackToGeneral()"
        >
          {{ 'courses.submodule.back' | t }}
        </generic-button>
      </div>
    </section>
  `,
  styles: `
    :host {
      display: block;
      padding: 1rem 0;
    }

    .submodule-container {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 1.5rem;
    }

    .actions-row {
      display: flex;
      justify-content: center;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortSubmodulePageComponent {
  private readonly router = inject(Router);
  private readonly facade = inject(CohortContextFacade);
  private readonly i18n = inject(I18nPort);

  /** i18n key of the submodule title, bound from route data or parent input. */
  readonly title = input<string>('courses.submodule.defaultTitle');

  /** i18n key of the submodule description, bound from route data or parent input. */
  readonly description = input<string>('');

  readonly resolvedDescription = computed<string>(() => {
    this.i18n.lang();
    const customDesc = this.description();
    if (customDesc) return this.i18n.t(customDesc);
    const courseName =
      this.facade.cohort()?.courseBaseName ?? this.i18n.t('courses.submodule.fallbackCourse');
    return this.i18n.t('courses.submodule.description', { name: courseName });
  });

  goBackToGeneral(): void {
    const id = this.facade.cohort()?.id;
    if (id) {
      void this.router.navigate(['/courses', id, 'general']);
    }
  }
}
