import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericIcon,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
} from '@2026-p4-fe/ui';

import { AppDateTimePipe } from '../../../../core/format';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { SandboxExecution } from '../../../../core/models/sandbox-execution.model';
import { statusView } from '../../../../core/ui/status/status-tone';
import {
  causeKey,
  durationSeconds,
  isPastMotorWindow,
  statusFamily,
} from '../../domain/execution-view';

/** A teacher asked to grade an execution again; `trigger` is where the focus returns afterwards. */
export interface RegradeRequest {
  readonly execution: SandboxExecution;
  readonly trigger: GenericButton;
}

/**
 * Executions of one challenge as a table: attempt, status, duration, date, cause of the error and,
 * only on a row that failed because of the system and can be run again, the «Volver a corregir»
 * action. It owns no data and calls nothing: the page decides what the request does.
 */
@Component({
  selector: 'app-execution-table',
  imports: [
    AppDateTimePipe,
    GenericBadge,
    GenericButton,
    GenericIcon,
    GenericTable,
    GenericTableCell,
    TPipe,
  ],
  templateUrl: './execution-table.component.html',
  styleUrl: './execution-table.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ExecutionTableComponent {
  private readonly i18n = inject(I18nPort);

  readonly executions = input.required<readonly SandboxExecution[]>();
  /** Name of the challenge the executions belong to. */
  readonly challengeTitle = input.required<string>();
  /** Execution whose regrade is in flight: its action stays disabled. */
  readonly regradingId = input<string | null>(null);

  readonly regradeRequested = output<RegradeRequest>();

  private readonly executionsById = computed(
    () => new Map(this.executions().map(execution => [execution.id, execution])),
  );

  protected readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    const header = (key: string): string => this.i18n.t(`sandboxExecutions.table.${key}`);
    return [
      { key: 'attempt', header: header('attempt') },
      { key: 'challenge', header: header('challenge'), priority: 'secondary' },
      { key: 'status', header: header('status') },
      { key: 'duration', header: header('duration'), align: 'right', priority: 'secondary' },
      { key: 'queuedAt', header: header('date'), priority: 'secondary' },
      { key: 'cause', header: header('cause'), priority: 'secondary' },
      { key: 'runs', header: header('runs'), align: 'right', priority: 'secondary' },
      { key: 'action', header: header('actions') },
    ];
  });

  protected readonly rows = computed<GenericTableRow[]>(() =>
    this.executions().map(execution => ({
      id: execution.id,
      attempt: execution.attemptId,
      challenge: this.challengeTitle(),
      status: execution.status,
      duration: durationSeconds(execution.queuedAt, execution.finishedAt),
      queuedAt: execution.queuedAt,
      cause: execution.errorCause,
      runs: execution.regradeCount,
      action: this.canRegrade(execution),
    })),
  );

  protected executionOf(row: GenericTableRow): SandboxExecution {
    return this.executionsById().get(String(row['id']))!;
  }

  protected view(execution: SandboxExecution): ReturnType<typeof statusView> {
    return statusView(statusFamily(execution.status));
  }

  /** Only a system error that the Sandbox says it can run again. */
  protected canRegrade(execution: SandboxExecution): boolean {
    return execution.status === 'INTERNAL_ERROR' && execution.regradable;
  }

  /** The Motor has probably closed the correction: a regrade would not change the student's grade. */
  protected pastMotorWindow(execution: SandboxExecution): boolean {
    return isPastMotorWindow(execution.queuedAt);
  }

  protected causeKeyOf(execution: SandboxExecution): string | null {
    return causeKey(execution.errorCause);
  }

  protected durationText(execution: SandboxExecution): string | null {
    const total = durationSeconds(execution.queuedAt, execution.finishedAt);
    if (total === null) return null;
    const minutes = Math.floor(total / 60);
    const seconds = total % 60;
    return minutes > 0
      ? this.i18n.t('sandboxExecutions.table.durationMinutes', { minutes, seconds })
      : this.i18n.t('sandboxExecutions.table.durationSeconds', { seconds });
  }

  protected request(execution: SandboxExecution, trigger: GenericButton): void {
    this.regradeRequested.emit({ execution, trigger });
  }
}
