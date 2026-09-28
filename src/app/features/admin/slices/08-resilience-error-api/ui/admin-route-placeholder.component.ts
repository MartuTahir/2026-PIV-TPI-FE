import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { GenericEmptyState } from '@2026-p4-fe/ui';

const DEFAULT_SECTION_TITLE = 'Sección en construcción';

/**
 * Shared placeholder screen mounted by admin stub routes whose real feature
 * slice has not been implemented yet. Each route provides its own section
 * name through `data.sectionTitle`, bound automatically by Angular's
 * `withComponentInputBinding()`.
 */
@Component({
  selector: 'app-admin-route-placeholder',
  standalone: true,
  imports: [GenericEmptyState],
  template: `
    <section class="admin-route-placeholder">
      <generic-empty-state
        [title]="sectionTitle()"
        description="Esta sección está en construcción. El equipo la va a completar próximamente."
      />
    </section>
  `,
  styles: [
    `
      :host {
        display: block;
        padding: 1.5rem;
      }

      .admin-route-placeholder {
        display: grid;
        place-items: center;
        min-height: 240px;
        text-align: center;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminRoutePlaceholderComponent {
  readonly sectionTitle = input<string>(DEFAULT_SECTION_TITLE);
}
