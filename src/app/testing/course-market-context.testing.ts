import { Provider, Signal, signal } from '@angular/core';

import { CourseMarketContextService } from '../features/marketplace/data-access/course-market-context.service';

/**
 * Test double for the market hub context: no cohort request is made, and the
 * closed state of the course is whatever `closed` says, so a spec can flip it.
 */
export function courseMarketContextDouble(
  closed: Signal<boolean> = signal(false),
  options: { name?: Signal<string | null>; readOnly?: Signal<boolean> } = {},
): Provider {
  return {
    provide: CourseMarketContextService,
    useValue: {
      courseName: () => options.name ?? signal<string | null>(null),
      courseClosed: () => closed,
      professorReadOnly: () => options.readOnly ?? signal(false),
      canSeeOwnInventory: signal(true),
    },
  };
}
