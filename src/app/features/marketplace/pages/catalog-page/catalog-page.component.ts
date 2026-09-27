import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { JsonPipe } from '@angular/common';

import { GenericButton, GenericCallout, GenericEmptyState, GenericSpinner } from '@2026-p4-fe/ui';

import { parseEnrollmentError } from '../../data-access/enrollment-notice.models';
import { MarketplaceService } from '../../data-access/marketplace.service';
import { CourseEnrollmentNoticeComponent } from '../../ui/course-enrollment-notice';

@Component({
  selector: 'app-catalog-page',
  standalone: true,
  imports: [
    JsonPipe,
    GenericEmptyState,
    GenericCallout,
    GenericButton,
    GenericSpinner,
    CourseEnrollmentNoticeComponent,
  ],
  template: `
    <section class="placeholder-page">
      <header>
        <h2>Catalog</h2>
        <p>Marketplace placeholder data. Replace this example once the real API contract exists.</p>
      </header>

      @if (actionEnrollmentNotice(); as notice) {
        <app-course-enrollment-notice
          [status]="notice.status"
          [title]="notice.title"
          [message]="notice.message"
          [detail]="notice.detail"
          (retry)="clearActionError()"
        />
      }

      @if (itemsResource.isLoading()) {
        <generic-spinner label="Loading placeholder data..." />
      } @else if (itemsResource.error()) {
        @if (catalogEnrollmentNotice(); as notice) {
          <app-course-enrollment-notice
            [status]="notice.status"
            [title]="notice.title"
            [message]="notice.message"
            [detail]="notice.detail"
            (retry)="itemsResource.reload()"
          />
        } @else {
          <generic-callout tone="red" title="Error">
            <p>Unable to load the placeholder example for this feature.</p>
            <generic-button variant="ghost" size="sm" (click)="itemsResource.reload()">
              Retry
            </generic-button>
          </generic-callout>
        }
      } @else if ((itemsResource.value()?.length ?? 0) === 0) {
        <generic-empty-state
          title="No placeholder items available"
          description="This scaffold is only here to demonstrate HttpGenericService usage until the real endpoint exists."
        />
      } @else {
        <!-- Placeholder rendering until the real models for this feature are defined. -->
        <ul class="items-list">
          @for (item of itemsResource.value() ?? []; track $index) {
            <li>
              <pre class="item-card">{{ item | json }}</pre>
            </li>
          }
        </ul>
      }
    </section>
  `,
  styles: [
    `
      :host {
        display: block;
        padding: 1.5rem;
      }

      .placeholder-page {
        display: grid;
        gap: 1rem;
      }

      .context {
        margin: 0;
        color: var(--tpi-text-secondary, #4b5563);
      }

      .items-list {
        display: grid;
        gap: 1rem;
        padding: 0;
        list-style: none;
      }

      .item-card {
        margin: 0;
        padding: 1rem;
        border: 1px solid var(--tpi-border, #e5e7eb);
        border-radius: var(--tpi-radius-md, 0.375rem);
        background: var(--tpi-surface, #ffffff);
        overflow-x: auto;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CatalogPageComponent {
  private readonly service = inject(MarketplaceService);
  readonly itemsResource = this.service.items;

  /** Captured action error during interactions or purchase flows. */
  readonly actionError = signal<unknown>(null);

  /** Parsed enrollment notice when the catalog query fails due to enrollment checks. */
  readonly catalogEnrollmentNotice = computed(() =>
    parseEnrollmentError(this.itemsResource.error()),
  );

  /** Parsed enrollment notice when an explicit user action fails due to enrollment checks. */
  readonly actionEnrollmentNotice = computed(() => parseEnrollmentError(this.actionError()));

  clearActionError(): void {
    this.actionError.set(null);
  }
}
