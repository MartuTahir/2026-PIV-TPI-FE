import { HttpContext } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericProgress,
  GenericSkeleton,
} from '@2026-p4-fe/ui';

import { HttpGenericService } from '../../../../../../core/http';
import { TPipe } from '../../../../../../core/i18n';
import { SKIP_ERROR_TOAST } from '../../../../../../core/interceptors/auth.interceptor';
import {
  CodeProvenance,
  evidenceProvenanceEndpoint,
  provenanceShares,
} from '../../data-access/evidence-integrity';

/**
 * Where the code of the attempt came from, as four labelled bars. It is always presented as an estimate
 * by timing: it says how the text appeared, not who wrote it, and every bar carries its own number and text
 * so nothing depends on color.
 */
@Component({
  selector: 'app-evidence-provenance',
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericProgress,
    GenericSkeleton,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="origin__head">
      <h3>{{ 'evidencePanel.integrity.provenance.title' | t }}</h3>
      <generic-badge tone="neutral">
        {{ 'evidencePanel.integrity.provenance.estimate' | t }}
      </generic-badge>
    </header>
    <p class="origin__note" role="note">{{ 'evidencePanel.integrity.provenance.note' | t }}</p>
    @if (provenance.isLoading()) {
      <generic-skeleton variant="text" [lines]="4" />
    } @else if (provenance.error()) {
      <generic-empty-state
        [title]="'evidencePanel.integrity.loadError.title' | t"
        [description]="'evidencePanel.integrity.loadError.description' | t"
      >
        <generic-button action variant="secondary" (click)="provenance.reload()">
          {{ 'evidencePanel.retry' | t }}
        </generic-button>
      </generic-empty-state>
    } @else if (data(); as result) {
      @if (result.totalChars === 0) {
        <generic-empty-state
          [title]="'evidencePanel.integrity.provenance.empty.title' | t"
          [description]="'evidencePanel.integrity.provenance.empty.description' | t"
        />
      } @else {
        <ul class="origin__list">
          @for (share of shares(); track share.key) {
            <li>
              <generic-progress
                [value]="share.chars"
                [max]="result.totalChars"
                [label]="'evidencePanel.integrity.provenance.origins.' + share.key + '.label' | t"
                [valueText]="
                  'evidencePanel.integrity.provenance.value'
                    | t: { chars: share.chars, percent: share.percent }
                "
                [showValue]="false"
              />
              <p class="origin__value">
                {{
                  'evidencePanel.integrity.provenance.value'
                    | t: { chars: share.chars, percent: share.percent }
                }}
              </p>
              <p class="origin__help">
                {{ 'evidencePanel.integrity.provenance.origins.' + share.key + '.help' | t }}
              </p>
            </li>
          }
        </ul>
        @if (!result.estimated) {
          <generic-callout tone="warning">
            {{ 'evidencePanel.integrity.provenance.notEstimated' | t }}
          </generic-callout>
        }
      }
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--space-3);
      min-width: 0;
    }
    .origin__head {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
      align-items: center;
    }
    .origin__head h3 {
      margin: 0;
    }
    .origin__note,
    .origin__help,
    .origin__value {
      margin: 0;
      color: var(--tpi-text-secondary);
    }
    .origin__value {
      color: var(--tpi-text);
      font-weight: 600;
    }
    .origin__help {
      font-size: var(--fs-small);
    }
    .origin__list {
      display: grid;
      gap: var(--space-3);
      margin: 0;
      padding: 0;
      list-style: none;
    }
  `,
})
export class EvidenceProvenanceComponent {
  private readonly http = inject(HttpGenericService);

  /** The attempt whose origin is estimated. */
  readonly attemptId = input.required<string>();

  readonly provenance = this.http.resource<CodeProvenance>(() => ({
    url: evidenceProvenanceEndpoint(this.attemptId()),
    context: new HttpContext().set(SKIP_ERROR_TOAST, true),
  }));

  readonly data = computed(() =>
    this.provenance.status() === 'error' ? undefined : this.provenance.value(),
  );

  readonly shares = computed(() => {
    const value = this.data();
    return value ? provenanceShares(value) : [];
  });
}
