import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { JsonPipe } from '@angular/common';

import { TpiEmptyStateComponent } from '@2026-p4-fe/ui/empty-state';
import { TpiErrorStateComponent } from '@2026-p4-fe/ui/error-state';
import { TpiSpinnerComponent } from '@2026-p4-fe/ui/spinner';

import { ChallengesService } from '../../data-access/challenges.service';

@Component({
  selector: 'app-challenge-detail-page',
  standalone: true,
  imports: [JsonPipe, TpiEmptyStateComponent, TpiErrorStateComponent, TpiSpinnerComponent],
  template: `
    <section class="placeholder-page">
      <header>
        <h2>Challenge Detail</h2>
        <p>Challenge placeholder data. Replace this example once the real API contract exists.</p>
      </header>

      @if (challengeId(); as currentContext) {
        <p class="context">Challenge context: {{ currentContext }}</p>
      }

      @if (itemsResource.isLoading()) {
        <tpi-spinner message="Loading placeholder data..."></tpi-spinner>
      } @else if (itemsResource.error()) {
        <tpi-error-state
          message="Unable to load the placeholder example for this feature."
          retryLabel="Retry"
          (retryClicked)="itemsResource.reload()"
        ></tpi-error-state>
      } @else if ((itemsResource.value()?.length ?? 0) === 0) {
        <tpi-empty-state
          title="No placeholder items available"
          description="This scaffold is only here to demonstrate HttpGenericService usage until the real endpoint exists."
          icon="🧪"
        ></tpi-empty-state>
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
export class ChallengeDetailPageComponent {
  private readonly service = inject(ChallengesService);

  readonly challengeId = input<string>();
  readonly itemsResource = this.service.items;
}
