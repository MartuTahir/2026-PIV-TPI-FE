import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { GenericCard } from '@2026-p4-fe/ui';

/**
 * A scrollable section with a header and optional view-all link.
 * Used for attendance, attempts, and other list sections on the dashboard.
 */
@Component({
  selector: 'app-dashboard-section',
  standalone: true,
  imports: [GenericCard],
  template: `
    <generic-card padding="none" class="section-card">
      <header class="section-header">
        <div class="section-titles">
          <h2 class="section-title" [id]="headingId()">{{ title() }}</h2>
          @if (subtitle()) {
            <p class="section-subtitle">{{ subtitle() }}</p>
          }
        </div>
        @if (viewAllLink()) {
          <a class="view-all" [routerLink]="viewAllLink()" [attr.aria-label]="viewAllLabel()">
            {{ viewAllLabel() }}
          </a>
        }
      </header>
      <div
        class="section-content"
        [style.max-height.px]="maxHeight()"
        [class.has-scroll]="hasScroll()"
      >
        <ng-content />
      </div>
    </generic-card>
  `,
  styles: `
    :host {
      display: block;
    }

    .section-card {
      display: flex;
      flex-direction: column;
      height: 100%;
    }

    .section-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-2);
      padding: var(--space-3) var(--space-4);
      border-bottom: 1px solid var(--tpi-border);
      flex-shrink: 0;
    }

    .section-titles {
      display: flex;
      flex-direction: column;
      gap: var(--space-1);
      min-width: 0;
    }

    .section-title {
      margin: 0;
      font-size: var(--fs-lg);
      font-weight: 700;
      color: var(--tpi-text);
      line-height: 1.2;
    }

    .section-subtitle {
      margin: 0;
      font-size: var(--fs-small);
      color: var(--tpi-text-secondary);
    }

    .view-all {
      font-size: var(--fs-small);
      color: var(--tpi-primary);
      text-decoration: none;
      font-weight: 500;
      white-space: nowrap;
      flex-shrink: 0;
    }

    .view-all:hover {
      text-decoration: underline;
    }

    .section-content {
      flex: 1;
      min-height: 0;
      overflow: hidden;
    }

    .section-content.has-scroll {
      overflow-y: auto;
      padding: var(--space-3) var(--space-4);
    }

    .section-content:not(.has-scroll) {
      padding: var(--space-3) var(--space-4);
    }

    /* Custom scrollbar for webkit */
    .section-content.has-scroll::-webkit-scrollbar {
      width: 6px;
    }

    .section-content.has-scroll::-webkit-scrollbar-track {
      background: transparent;
    }

    .section-content.has-scroll::-webkit-scrollbar-thumb {
      background-color: var(--tpi-border);
      border-radius: 3px;
    }

    .section-content.has-scroll::-webkit-scrollbar-thumb:hover {
      background-color: var(--tpi-text-secondary);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashboardSectionComponent {
  readonly title = input.required<string>();
  readonly subtitle = input<string>('');
  readonly headingId = input.required<string>();
  readonly viewAllLink = input<string | string[] | null>(null);
  readonly viewAllLabel = input<string>('');
  readonly maxHeight = input<number>(300);
  readonly hasScroll = input(false);
}
