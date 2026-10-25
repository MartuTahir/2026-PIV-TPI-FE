import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { GenericButtonStyle, GenericIcon } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';

/** Absolute path of the student's inventory and equip screen (`roadmap.routes.ts`). */
export const STUDENT_INVENTORY_PATH = '/roadmap/student/inventory';

/**
 * Entry point to "My inventory" for the course on screen. The inventory page cannot work out the
 * course by itself and shows "pick a course" without `?course=`, so this link always carries it.
 * It renders nothing while the course id is unknown instead of opening that empty state. Hiding it
 * from non-students is up to the consumer, which knows the session role.
 */
@Component({
  selector: 'app-inventory-link',
  imports: [RouterLink, GenericButtonStyle, GenericIcon, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (courseId()) {
      <a
        genericButton
        variant="secondary"
        size="sm"
        class="inventory-link"
        [routerLink]="inventoryPath"
        [queryParams]="{ course: courseId() }"
      >
        <generic-icon name="bag" [size]="18" />
        <span>{{ 'inventoryLink.label' | t }}</span>
      </a>
    }
  `,
})
export class InventoryLinkComponent {
  /** Cohort id of the course whose inventory opens; the `course` query param of the page. */
  readonly courseId = input.required<string>();

  protected readonly inventoryPath = STUDENT_INVENTORY_PATH;
}
