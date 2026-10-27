import { ChangeDetectionStrategy, Component, computed, effect, inject, input } from '@angular/core';
import { MarketHeaderDataService } from '../../data-access/market-header-data.service';
import { MarketReturnService } from '../../data-access/market-return.service';
import { CourseMarketHeaderComponent } from '../../ui/course-market-header';

/** One data boundary for the header of every course market tab. */
@Component({
  selector: 'app-market-header',
  imports: [CourseMarketHeaderComponent],
  template: `
    <app-course-market-header
      [courseId]="courseId()"
      [courseName]="courseName()"
      [showInventory]="showInventory()"
      [courses]="data.courses()"
      [coursesLoading]="data.assigned.isLoading()"
      [balance]="balance()"
      [reservedBalance]="reserved()"
      [returnTo]="returnTo()"
    />
  `,
  styles: ':host { display: block; }',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MarketHeaderComponent {
  readonly courseId = input.required<string>();
  readonly courseName = input<string | null>(null);
  /** Personal money and purchase history are only available to students. */
  readonly showInventory = input(true);
  protected readonly data = inject(MarketHeaderDataService);
  private readonly wallet = computed(() => this.data.walletOf(this.courseId()));
  protected readonly balance = computed(() => this.wallet()?.available ?? null);
  protected readonly reserved = computed(() => this.wallet()?.reserved ?? null);
  private readonly marketReturn = inject(MarketReturnService);
  /** The 3D world unit the market was opened from (#1369). */
  protected readonly returnTo = computed(() => this.marketReturn.returnUrlFor(this.courseId()));

  constructor() {
    effect(() => this.data.openAccount(this.showInventory() ? this.courseId() : undefined));
  }
}
