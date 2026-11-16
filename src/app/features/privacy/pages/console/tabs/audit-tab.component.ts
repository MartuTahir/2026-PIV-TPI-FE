import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericIcon,
  GenericSelect,
  GenericTable,
  type GenericSelectOption,
  type GenericTableColumn,
  type GenericTableRow,
} from '@2026-p4-fe/ui';

import { ErrorStateComponent } from '../../../../../core/ui/error-state/error-state.component';
import { I18nPort, TPipe } from '../../../../../core/i18n';
import { ExportService } from '../../../../../core/services/export.service';
import { PermissionsService } from '../../../../../core/services/permissions.service';
import { tap } from 'rxjs';

import { ApiError } from '../../../../../core/models/problem-details.model';
import { elevationMinutesLeft } from '../../../data-access/deadline';
import { PrivacyElevationService } from '../../../data-access/privacy-elevation.service';
import { createConfirmFlow } from '../../../data-access/confirm-flow';
import { PrivacyConsoleApi } from '../../../data-access/privacy-console.api';
import type { PrivacyScope } from '../../../data-access/privacy.models';
import { ConfirmFlowDialogComponent } from '../../../ui/confirm-flow-dialog/confirm-flow-dialog.component';
import { PrivacyPager } from '../../../data-access/privacy-pager';
import { safeValue } from '../../../data-access/safe-value';

type AuditKind = 'paged' | 'mine' | 'access-log';
const PAGE_SIZE = 8;

/**
 * Audit of movements: the whole organization (or the platform chain), "My movements", and the log of
 * sensitive reads, with the integrity indicator of the chain. Entries carry codes and counts only:
 * no names, no justification text. Exporting the audit is itself audited and asks the typed scope.
 */
@Component({
  selector: 'app-privacy-audit-tab',
  standalone: true,
  imports: [
    ConfirmFlowDialogComponent,
    ErrorStateComponent,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericIcon,
    GenericSelect,
    GenericTable,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="bar">
      <generic-select
        [label]="'privacy.audit.view' | t"
        [options]="kindOptions()"
        [value]="kind()"
        (valueChange)="setKind($event)"
      />
      @if (verify.value(); as chain) {
        <generic-badge [tone]="chain.intact ? 'success' : 'danger'">
          <generic-icon [name]="chain.intact ? 'check' : 'alert'" [size]="14" />
          {{
            (chain.intact
              ? chain.entries === 1
                ? 'privacy.audit.intactOne'
                : 'privacy.audit.intact'
              : 'privacy.audit.broken'
            ) | t: { entries: chain.entries, seq: chain.brokenAtSeq ?? 0 }
          }}
        </generic-badge>
      } @else if (verify.error()) {
        <generic-badge tone="gold">{{ 'privacy.audit.verifyError' | t }}</generic-badge>
      }
      @if (canExport()) {
        <generic-button variant="secondary" (click)="exportAudit()">
          {{ 'privacy.audit.export' | t }}
        </generic-button>
      }
    </div>

    @if (exportFailed()) {
      <generic-callout tone="danger" [live]="true">
        {{ 'privacy.audit.exportFailed' | t }}
      </generic-callout>
    }

    @if (audit.error()) {
      <app-error-state
        [description]="'privacy.audit.loadError' | t"
        [retryLabel]="'common.actions.retry' | t"
        (retry)="audit.reload()"
      />
    } @else {
      <generic-table
        [columns]="columns()"
        [rows]="rows()"
        [pageSize]="size()"
        [total]="audit.value()?.totalElements ?? 0"
        [page]="page()"
        (pageChange)="page.set($event)"
        (pageSizeChange)="setSize($event)"
        [pageSizeOptions]="pager.sizes"
        [paginationLabels]="pager.labels()"
        [searchPlaceholder]="pager.search()"
        [rangeLabel]="pager.range()"
        [caption]="'privacy.audit.caption' | t"
        [emptyMessage]="'privacy.audit.empty' | t"
      />
    }
    <app-confirm-flow-dialog [flow]="flow" />
  `,
  styleUrl: './audit-tab.component.css',
})
export class AuditTabComponent {
  protected readonly pager = inject(PrivacyPager);
  private readonly api = inject(PrivacyConsoleApi);
  private readonly i18n = inject(I18nPort);
  private readonly permissions = inject(PermissionsService);
  private readonly exporter = inject(ExportService);
  private readonly elevation = inject(PrivacyElevationService);
  protected readonly exportFailed = signal(false);
  protected readonly flow = createConfirmFlow();
  protected readonly size = signal(PAGE_SIZE);

  readonly scope = input.required<PrivacyScope>();
  protected readonly kind = signal<AuditKind>('paged');
  protected readonly page = signal(0);

  protected readonly audit = this.api.auditResource(this.scope, this.kind, () => ({
    page: this.page(),
    size: this.size(),
  }));
  protected readonly verify = this.api.verifyChainResource(this.scope);

  protected readonly canExport = computed(() =>
    this.permissions.can(
      this.scope() === 'platform' ? 'readPlatformPrivacyAudit' : 'readPrivacyAudit',
    ),
  );

  protected readonly kindOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return (['paged', 'mine', 'access-log'] as const).map(value => ({
      value,
      label: this.i18n.t(`privacy.audit.kinds.${value}`),
    }));
  });

  protected readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    return ['when', 'actionName', 'actor', 'scopeName', 'outcomeName'].map(key => ({
      key,
      header: this.i18n.t(`privacy.audit.columns.${key}`),
      priority:
        key === 'when' || key === 'actionName' ? ('primary' as const) : ('secondary' as const),
    }));
  });

  protected readonly rows = computed<GenericTableRow[]>(() => {
    this.i18n.lang();
    return (safeValue(this.audit)?.content ?? []).map(entry => ({
      id: String(entry.seq),
      when: new Date(entry.createdAt).toLocaleString(this.i18n.locale()),
      actionName:
        this.i18n.t(`privacy.audit.actions.${entry.action}`) ===
        `privacy.audit.actions.${entry.action}`
          ? entry.action
          : this.i18n.t(`privacy.audit.actions.${entry.action}`),
      // Actors are opaque ids: only the tail is shown.
      actor: entry.actorId ? `#${entry.actorId.slice(-6)}` : '',
      scopeName: this.known(`privacy.types.${entry.scope}.title`, entry.scope),
      outcomeName: this.known(`privacy.audit.outcomes.${entry.outcome}`, entry.outcome),
    }));
  });

  /** A translated text, or an empty cell when the back end sent something the screen has no words for. */
  private known(key: string, value: string | undefined): string {
    if (!value) return '';
    const text = this.i18n.t(key);
    return text === key ? '' : text;
  }

  protected setSize(size: number): void {
    this.size.set(size);
    this.page.set(0);
  }

  protected setKind(value: string): void {
    this.kind.set(value as AuditKind);
    this.page.set(0);
  }

  /** The CSV of the chain on screen. Without an active elevation the elevation is asked first. */
  protected exportAudit(): void {
    const scope = this.scope();
    const left = elevationMinutesLeft(this.elevation.expiresAt(scope));
    if (left > 0) this.download();
    else this.askElevation();
  }

  private download(): void {
    const table = this.kind() === 'access-log' ? 'ACCESS' : 'AUDIT';
    this.exportFailed.set(false);
    this.api.exportAudit(this.scope(), table).subscribe({
      next: blob => this.exporter.saveBlob(blob, `privacy-audit-${table.toLowerCase()}.csv`),
      error: (error: unknown) => {
        // The back end says the elevation ended: ask for it again and retry once.
        if (error instanceof ApiError && error.code === 'USERS_PRIVACY_ELEVATION_REQUIRED') {
          this.elevation.clear(this.scope());
          this.askElevation();
        } else {
          this.exportFailed.set(true);
        }
      },
    });
  }

  private askElevation(): void {
    const scope = this.scope();
    this.flow.ask({
      title: this.i18n.t('privacy.drawer.elevation.title'),
      message: this.i18n.t('privacy.audit.exportMessage'),
      confirmLabelKey: 'privacy.drawer.elevation.button',
      run: confirmation =>
        this.api
          .elevate(scope, confirmation)
          .pipe(tap(granted => this.elevation.set(scope, granted.expiresAt))),
      done: () => this.download(),
    });
  }
}
