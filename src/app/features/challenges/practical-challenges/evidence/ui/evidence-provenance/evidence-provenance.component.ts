import { HttpContext } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericSkeleton,
  GenericTable,
  type GenericTableColumn,
  type GenericTableRow,
} from '@2026-p4-fe/ui';

import { HttpGenericService } from '../../../../../../core/http';
import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { SKIP_ERROR_TOAST } from '../../../../../../core/interceptors/auth.interceptor';
import { EvidenceInfoHintComponent } from '../evidence-info-hint/evidence-info-hint.component';
import {
  CodeProvenance,
  evidenceProvenanceEndpoint,
  provenanceShares,
} from '../../data-access/evidence-integrity';

/** Share of the code that did not appear as typing from which the table warns, and from which it flags. */
const WARNING_SHARE = 50;
const DANGER_SHARE = 75;

/**
 * Where the code of the attempt came from, as a table of five rows: how the text appeared, what that means,
 * how many characters and what share of the total. It is always presented as an estimate by timing: it
 * says how the text appeared, not who wrote it.
 */
@Component({
  selector: 'app-evidence-provenance',
  imports: [
    EvidenceInfoHintComponent,
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericSkeleton,
    GenericTable,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="origin__head">
      <h3>{{ 'evidencePanel.integrity.provenance.title' | t }}</h3>
      <app-evidence-info-hint [text]="hint()" />
    </header>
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
        @if (level(); as tone) {
          <generic-callout
            [tone]="tone"
            [title]="'evidencePanel.integrity.provenance.level.' + tone + '.title' | t"
          >
            {{
              'evidencePanel.integrity.provenance.level.' + tone + '.description'
                | t: { percent: outside() }
            }}
          </generic-callout>
        }
        <generic-table
          [rowTone]="rowTone"
          [caption]="'evidencePanel.integrity.provenance.caption' | t"
          [columns]="columns()"
          [rows]="tableRows()"
          rowKey="id"
          [emptyMessage]="'evidencePanel.integrity.provenance.empty.title' | t"
        />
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
  `,
})
export class EvidenceProvenanceComponent {
  private readonly http = inject(HttpGenericService);
  private readonly i18n = inject(I18nPort);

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

  /** The estimate disclaimer and how a change is attributed, for the "i" next to the title. */
  readonly hint = computed(() => {
    this.i18n.lang();
    return `${this.i18n.t('evidencePanel.integrity.provenance.estimate')}: ${this.i18n.t('evidencePanel.integrity.provenance.note')}`;
  });

  /**
   * The share of the code that did not appear as typing: pasted, similar to the tutor or unexplained. What an agent
   * applied under the attempt's policy is shown in its own row but does not raise the notice.
   */
  readonly outside = computed(() =>
    this.shares()
      .filter(share => share.key !== 'typed' && share.key !== 'agentApplied')
      .reduce((sum, share) => sum + share.percent, 0),
  );

  /** `danger` from 75 %, `warning` from 50 %, nothing below: it colors the rows and opens the notice. */
  readonly level = computed<'warning' | 'danger' | null>(() => {
    const share = this.outside();
    return share >= DANGER_SHARE ? 'danger' : share >= WARNING_SHARE ? 'warning' : null;
  });

  /** A row of an origin other than typing takes the tone of its own share (`gold` is the table's warning). */
  readonly rowTone = (row: GenericTableRow): 'gold' | 'danger' | null => {
    if (row['id'] === 'typed' || row['id'] === 'agentApplied') return null;
    const share = Number(row['share']);
    return share >= DANGER_SHARE ? 'danger' : share >= WARNING_SHARE ? 'gold' : null;
  };

  readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    const header = (key: string): string =>
      this.i18n.t(`evidencePanel.integrity.provenance.columns.${key}`);
    return [
      { key: 'origin', header: header('origin') },
      { key: 'meaning', header: header('meaning') },
      { key: 'chars', header: header('chars'), align: 'right' },
      { key: 'percent', header: header('percent'), align: 'right' },
    ];
  });

  readonly tableRows = computed<GenericTableRow[]>(() => {
    this.i18n.lang();
    return this.shares().map(share => ({
      id: share.key,
      origin: this.i18n.t(`evidencePanel.integrity.provenance.origins.${share.key}.label`),
      meaning: this.i18n.t(`evidencePanel.integrity.provenance.origins.${share.key}.help`),
      chars: share.chars,
      percent: `${share.percent} %`,
      share: share.percent,
    }));
  });
}
