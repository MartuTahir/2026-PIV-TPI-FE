import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericDataList,
  GenericInput,
  GenericSectionCard,
  GenericSelect,
  GenericTable,
  type GenericDataItem,
  type GenericSelectOption,
  type GenericTableColumn,
  type GenericTableRow,
} from '@2026-p4-fe/ui';

import { tap } from 'rxjs';

import { I18nPort, TPipe } from '../../../../../core/i18n';
import { PermissionsService } from '../../../../../core/services/permissions.service';
import { createConfirmFlow } from '../../../data-access/confirm-flow';
import { PrivacyConsoleApi } from '../../../data-access/privacy-console.api';
import type { SweepResult } from '../../../data-access/privacy.models';
import { ConfirmFlowDialogComponent } from '../../../ui/confirm-flow-dialog/confirm-flow-dialog.component';
import { HelpHintComponent } from '../../../../../core/ui/help-hint/help-hint.component';
import { PRIVACY_HELP_TOPICS } from '../../../help-topics';
import { PrivacyPager } from '../../../data-access/privacy-pager';
import { safeValue } from '../../../data-access/safe-value';

/** Chains a platform admin can truncate once their entries are old enough. */
const CHAIN_TABLES = ['audit', 'access_log', 'request_log', 'erasure_ledger'] as const;

/**
 * Platform maintenance: the retention sweep (a dry run first, a real run asks to type SWEEP), the
 * re-application of erasures after a backup restore (asks to type RESTORE) and the truncation of
 * the expired prefix of an audit chain (asks to type the chain key). All three are irreversible
 * class: the double confirmation plus the typed word.
 */
@Component({
  selector: 'app-privacy-maintenance-tab',
  standalone: true,
  imports: [
    ConfirmFlowDialogComponent,
    GenericButton,
    GenericCallout,
    GenericDataList,
    GenericInput,
    GenericSectionCard,
    GenericSelect,
    GenericTable,
    HelpHintComponent,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="stack">
      <generic-section-card
        [title]="'privacy.maintenance.sweep.title' | t"
        [headingLevel]="3"
        [description]="'privacy.maintenance.sweep.lead' | t"
      >
        <app-help-hint headerEnd [topic]="help.sweep" />
        <div class="section">
          <div class="actions">
            <generic-button variant="secondary" [disabled]="!canWrite()" (click)="sweep(true)">
              {{ 'privacy.maintenance.sweep.dryRun' | t }}
            </generic-button>
            <generic-button variant="danger" [disabled]="!canWrite()" (click)="sweep(false)">
              {{ 'privacy.maintenance.sweep.run' | t }}
            </generic-button>
          </div>
          @if (sweepResult(); as result) {
            <generic-callout [tone]="result.dryRun ? 'info' : 'success'" [live]="true">
              {{
                (result.dryRun
                  ? 'privacy.maintenance.sweep.dryResult'
                  : 'privacy.maintenance.sweep.result'
                ) | t
              }}
            </generic-callout>
            <generic-data-list [items]="sweepItems()" [columns]="2" [dense]="true" />
          }
        </div>
      </generic-section-card>

      <generic-section-card [title]="'privacy.maintenance.restore.title' | t" [headingLevel]="3">
        <div class="section">
          <generic-callout tone="warning">
            {{ 'privacy.maintenance.restore.lead' | t }}
          </generic-callout>
          <div class="actions">
            <generic-button variant="danger" [disabled]="!canWrite()" (click)="restore()">
              {{ 'privacy.maintenance.restore.start' | t }}
            </generic-button>
          </div>
          <generic-table
            [columns]="restoreColumns()"
            [rows]="restoreRows()"
            [compact]="true"
            [pageSize]="8"
            [pageSizeOptions]="[]"
            [paginationLabels]="pager.labels()"
            [searchPlaceholder]="pager.search()"
            [rangeLabel]="pager.range()"
            [caption]="'privacy.maintenance.restore.listTitle' | t"
            [emptyMessage]="'privacy.maintenance.restore.empty' | t"
          />
          @if (reapplied() !== null) {
            <generic-callout tone="success" [live]="true">
              {{
                (reapplied() === 1
                  ? 'privacy.maintenance.restore.resultOne'
                  : 'privacy.maintenance.restore.result'
                ) | t: { count: reapplied() ?? 0 }
              }}
            </generic-callout>
          }
        </div>
      </generic-section-card>

      <generic-section-card
        [title]="'privacy.maintenance.truncate.title' | t"
        [headingLevel]="3"
        [description]="'privacy.maintenance.truncate.lead' | t"
      >
        <div class="section">
          <div class="grid">
            <generic-select
              [label]="'privacy.maintenance.truncate.table' | t"
              [placeholder]="'privacy.choose' | t"
              [options]="tableOptions()"
              [value]="table()"
              (valueChange)="table.set($event)"
            />
            <generic-input
              [label]="'privacy.maintenance.truncate.scopeKey' | t"
              [hint]="'privacy.maintenance.truncate.scopeKeyHint' | t"
              [value]="scopeKey()"
              (valueChange)="scopeKey.set($event.trim())"
            />
            <generic-input
              type="number"
              [label]="'privacy.maintenance.truncate.upToSeq' | t"
              [hint]="'privacy.maintenance.truncate.upToSeqHint' | t"
              [value]="upToSeq()"
              (valueChange)="upToSeq.set($event)"
            />
          </div>
          <div class="actions">
            @if (canWrite() && !canTruncate()) {
              <p class="reason">{{ 'privacy.reasons.truncate' | t }}</p>
            }
            <generic-button variant="danger" [disabled]="!canTruncate()" (click)="truncate()">
              {{ 'privacy.maintenance.truncate.run' | t }}
            </generic-button>
          </div>
          @if (removed() !== null) {
            <generic-callout tone="success" [live]="true">
              {{
                (removed() === 1
                  ? 'privacy.maintenance.truncate.resultOne'
                  : 'privacy.maintenance.truncate.result'
                ) | t: { count: removed() ?? 0 }
              }}
            </generic-callout>
          }
        </div>
      </generic-section-card>
    </div>
    <app-confirm-flow-dialog [flow]="flow" />
  `,
  styleUrl: './maintenance-tab.component.css',
})
export class MaintenanceTabComponent {
  protected readonly pager = inject(PrivacyPager);
  protected readonly help = PRIVACY_HELP_TOPICS;
  private readonly api = inject(PrivacyConsoleApi);
  private readonly i18n = inject(I18nPort);
  private readonly permissions = inject(PermissionsService);
  protected readonly flow = createConfirmFlow();

  protected readonly canWrite = computed(() =>
    this.permissions.can('executePlatformPrivacyRestores'),
  );

  protected readonly restores = this.api.restoresResource();
  protected readonly sweepResult = signal<SweepResult | null>(null);
  protected readonly reapplied = signal<number | null>(null);
  protected readonly removed = signal<number | null>(null);

  protected readonly table = signal<string>('audit');
  protected readonly scopeKey = signal('PLATFORM');
  protected readonly upToSeq = signal('');

  protected readonly tableOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return CHAIN_TABLES.map(value => ({
      value,
      label: this.i18n.t(`privacy.maintenance.truncate.tables.${value}`),
    }));
  });
  protected readonly restoreColumns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    return ['status', 'startedAt', 'finishedAt', 'reapplied'].map(key => ({
      key,
      header: this.i18n.t(`privacy.maintenance.restore.columns.${key}`),
      priority:
        key === 'status' || key === 'reapplied' ? ('primary' as const) : ('secondary' as const),
    }));
  });
  protected readonly restoreRows = computed<GenericTableRow[]>(() => {
    this.i18n.lang();
    const when = (value?: string | null): string =>
      value ? new Date(value).toLocaleString(this.i18n.locale()) : '';
    return (safeValue(this.restores) ?? []).map(run => {
      const key = `privacy.maintenance.restore.states.${run.status}`;
      const text = this.i18n.t(key);
      return {
        id: run.id,
        status: text === key ? run.status : text,
        startedAt: when(run.startedAt),
        finishedAt: when(run.finishedAt),
        reapplied: run.reapplied ?? 0,
      };
    });
  });
  protected readonly sweepItems = computed<GenericDataItem[]>(() =>
    Object.entries(this.sweepResult()?.counts ?? {}).map(([key, value]) => ({
      label: key,
      value,
    })),
  );
  protected readonly canTruncate = computed(() => {
    const seq = Number(this.upToSeq());
    return this.canWrite() && this.scopeKey() !== '' && Number.isInteger(seq) && seq > 0;
  });

  protected sweep(dryRun: boolean): void {
    this.flow.ask({
      title: this.i18n.t(
        dryRun ? 'privacy.maintenance.sweep.dryRun' : 'privacy.maintenance.sweep.run',
      ),
      message: this.i18n.t(
        dryRun ? 'privacy.maintenance.sweep.dryMessage' : 'privacy.maintenance.sweep.message',
      ),
      // A dry run changes nothing; only the real one asks to type the word.
      scopeToType: dryRun ? undefined : 'SWEEP',
      destructive: !dryRun,
      run: confirmation =>
        this.api.sweep(dryRun, confirmation).pipe(tap(result => this.sweepResult.set(result))),
    });
  }

  protected restore(): void {
    this.flow.ask({
      title: this.i18n.t('privacy.maintenance.restore.start'),
      message: this.i18n.t('privacy.maintenance.restore.message'),
      scopeToType: 'RESTORE',
      destructive: true,
      run: confirmation =>
        this.api.restore(confirmation).pipe(
          tap(result => {
            this.reapplied.set(result.reapplied);
            this.restores.reload();
          }),
        ),
    });
  }

  protected truncate(): void {
    const body = {
      table: this.table(),
      scopeKey: this.scopeKey(),
      upToSeq: Number(this.upToSeq()),
    };
    this.flow.ask({
      title: this.i18n.t('privacy.maintenance.truncate.run'),
      message: this.i18n.t('privacy.maintenance.truncate.message'),
      // The chain key, e.g. `audit:PLATFORM`.
      scopeToType: `${body.table}:${body.scopeKey}`,
      destructive: true,
      run: confirmation =>
        this.api
          .truncateChain(body, confirmation)
          .pipe(tap(result => this.removed.set(result.removed))),
    });
  }
}
