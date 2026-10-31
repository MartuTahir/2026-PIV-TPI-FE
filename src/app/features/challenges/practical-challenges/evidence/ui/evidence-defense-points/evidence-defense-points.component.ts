import { HttpContext } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCard,
  GenericCodeBlock,
  GenericEmptyState,
  GenericSkeleton,
} from '@2026-p4-fe/ui';

import { HttpGenericService } from '../../../../../../core/http';
import { TPipe } from '../../../../../../core/i18n';
import { SKIP_ERROR_TOAST } from '../../../../../../core/interceptors/auth.interceptor';
import { DefensePoints, evidenceDefensePointsEndpoint } from '../../data-access/evidence-integrity';
import { evidenceSignalLabelKey } from '../../data-access/evidence-review-signals';

/**
 * Up to four stretches of code to ask the student about in an oral defense, each with the reason it was
 * picked and a jump to the event behind it. It is a reason to ask, never a charge: the text says so.
 */
@Component({
  selector: 'app-evidence-defense-points',
  imports: [
    GenericBadge,
    GenericButton,
    GenericCard,
    GenericCodeBlock,
    GenericEmptyState,
    GenericSkeleton,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p class="defense__note" role="note">{{ 'evidencePanel.integrity.defense.note' | t }}</p>
    @if (defense.isLoading()) {
      <generic-skeleton variant="text" [lines]="3" />
    } @else if (defense.error()) {
      <generic-empty-state
        [title]="'evidencePanel.integrity.loadError.title' | t"
        [description]="'evidencePanel.integrity.loadError.description' | t"
      >
        <generic-button action variant="secondary" (click)="defense.reload()">
          {{ 'evidencePanel.retry' | t }}
        </generic-button>
      </generic-empty-state>
    } @else if (data(); as result) {
      @if (result.points.length === 0) {
        <generic-empty-state
          [title]="'evidencePanel.integrity.defense.empty.title' | t"
          [description]="'evidencePanel.integrity.defense.empty.description' | t"
        />
      } @else {
        <ol class="defense__list">
          @for (point of result.points; track $index) {
            <li>
              <generic-card padding="md">
                <header class="defense__head">
                  <h4>
                    {{
                      'evidencePanel.charts.reviewSignals.types.' + labelKey(point.reasonCode) | t
                    }}
                  </h4>
                  <generic-badge tone="neutral">
                    {{ 'evidencePanel.integrity.defense.chars' | t: { chars: point.chars } }}
                  </generic-badge>
                </header>
                @if (point.file) {
                  <p class="defense__file">
                    {{ 'evidencePanel.integrity.defense.file' | t: { file: point.file } }}
                  </p>
                }
                @if (point.fragment) {
                  <generic-code-block [code]="point.fragment" [filename]="point.file ?? ''" />
                } @else {
                  <p class="defense__file">
                    {{ 'evidencePanel.integrity.defense.noFragment' | t }}
                  </p>
                }
                @if (point.eventIds.length > 0) {
                  <generic-button
                    variant="secondary"
                    size="sm"
                    (click)="eventSelected.emit(lastEvent(point.eventIds))"
                  >
                    {{ 'evidencePanel.integrity.defense.goToEvent' | t }}
                  </generic-button>
                }
              </generic-card>
            </li>
          }
        </ol>
      }
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--space-3);
      min-width: 0;
    }
    .defense__note,
    .defense__file {
      margin: 0;
      color: var(--tpi-text-secondary);
    }
    .defense__list {
      display: grid;
      gap: var(--space-3);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .defense__head {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
      align-items: center;
      justify-content: space-between;
    }
    .defense__head h4 {
      margin: 0;
    }
  `,
})
export class EvidenceDefensePointsComponent {
  private readonly http = inject(HttpGenericService);

  /** The attempt whose defense points are read. */
  readonly attemptId = input.required<string>();

  /** The event a point cites; the panel scrolls the trail to it. */
  readonly eventSelected = output<string>();

  readonly defense = this.http.resource<DefensePoints>(() => ({
    url: evidenceDefensePointsEndpoint(this.attemptId()),
    context: new HttpContext().set(SKIP_ERROR_TOAST, true),
  }));

  readonly data = computed(() =>
    this.defense.status() === 'error' ? undefined : this.defense.value(),
  );

  labelKey(code: string): string {
    return evidenceSignalLabelKey(code);
  }

  /** The last cited event is the one the stretch is about (the first may be a response it follows). */
  lastEvent(ids: readonly string[]): string {
    return ids[ids.length - 1];
  }
}
