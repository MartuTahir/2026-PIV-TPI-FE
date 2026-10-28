import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';

import { AccountingPageComponent } from '../../../accounting/pages/accounting-page/accounting-page.component';
import { CourseMarketContextService } from '../../data-access/course-market-context.service';
import { MarketHeaderComponent } from '../market-header/market-header.component';

/**
 * "Mi inventario" of the course market: the Economía hub (wallet, movements, equipment) with the
 * course fixed, under the market header, so the student does not leave the course for it.
 */
@Component({
  selector: 'app-course-inventory-page',
  imports: [AccountingPageComponent, MarketHeaderComponent],
  template: `
    <section class="course-market-page">
      <app-market-header
        [courseId]="courseId()"
        [courseName]="courseName()"
        [showInventory]="showInventory()"
      />
      <app-accounting-page [courseId]="courseId()" />
    </section>
  `,
  styleUrl: './course-inventory-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CourseInventoryPageComponent {
  private readonly context = inject(CourseMarketContextService);

  readonly courseId = input.required<string>();
  protected readonly courseName = this.context.courseName(() => this.courseId());
  protected readonly showInventory = this.context.canSeeOwnInventory;
}
