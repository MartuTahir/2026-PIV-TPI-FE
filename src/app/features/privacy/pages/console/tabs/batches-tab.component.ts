import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericListItem,
  GenericStepper,
  GenericTable,
  GenericTableCell,
  GenericTextarea,
  GenericTitle,
  type GenericStep,
  type GenericTableColumn,
  type GenericTableRow,
} from '@2026-p4-fe/ui';

import { ErrorStateComponent } from '../../../../../core/ui/error-state/error-state.component';
import { I18nPort, TPipe } from '../../../../../core/i18n';
import { PermissionsService } from '../../../../../core/services/permissions.service';
import { createConfirmFlow } from '../../../data-access/confirm-flow';
import { PrivacyConsoleApi } from '../../../data-access/privacy-console.api';
import type { DataBatch } from '../../../data-access/privacy.models';
import { ConfirmFlowDialogComponent } from '../../../ui/confirm-flow-dialog/confirm-flow-dialog.component';
import { MaskedPersonListComponent } from '../../../ui/masked-person-list/masked-person-list.component';
import { HelpHintComponent } from '../../../../../core/ui/help-hint/help-hint.component';
import { PRIVACY_HELP_TOPICS } from '../../../help-topics';
import { PrivacyPager } from '../../../data-access/privacy-pager';
import type { Person } from '../../../data-access/person-search';
import { PersonPickerComponent } from '../../../ui/person-picker/person-picker.component';
import { safeValue } from '../../../data-access/safe-value';

const STEP_IDS = ['people', 'preview', 'reason', 'confirm', 'approval', 'quarantine'] as const;

/**
 * Batch erasure in six steps: people, preview, reason and confirmation make the batch; the second
 * approval and the quarantine follow in the list. A batch always needs two different approvers,
 * then a quarantine (72 h by default), and only then it can run: executing asks to type its number.
 * People are told apart by id and shown only as short codes, never with a name.
 */
@Component({
  selector: 'app-privacy-batches-tab',
  standalone: true,
  imports: [
    ConfirmFlowDialogComponent,
    ErrorStateComponent,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericListItem,
    GenericStepper,
    GenericTable,
    GenericTableCell,
    GenericTextarea,
    GenericTitle,
    HelpHintComponent,
    MaskedPersonListComponent,
    PersonPickerComponent,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <generic-callout tone="warning">{{ 'privacy.batches.warning' | t }}</generic-callout>

    <generic-title [level]="3">{{ 'privacy.batches.newTitle' | t }}</generic-title>
    <p class="lead">{{ 'privacy.batches.newLead' | t }}</p>
    <generic-stepper [steps]="steps()" [currentIndex]="step()" [readonly]="true" />

    @switch (step()) {
      @case (0) {
        <app-person-picker
          [multiple]="true"
          [label]="'privacy.batches.people' | t"
          [hint]="'privacy.batches.peopleHint' | t"
          (picked)="addPerson($event)"
        />
        @if (people().length > 0) {
          <div role="list" class="chosen" [attr.aria-label]="'privacy.batches.chosen' | t">
            @for (person of people(); track person.id) {
              <generic-list-item [title]="person.name" [meta]="person.email">
                <generic-button
                  trailing
                  variant="quiet"
                  size="sm"
                  (click)="removePerson(person.id)"
                >
                  {{ 'privacy.batches.removePerson' | t }}
                </generic-button>
              </generic-list-item>
            }
          </div>
        }
      }
      @case (1) {
        <p>
          {{
            (ids().length === 1 ? 'privacy.batches.previewLeadOne' : 'privacy.batches.previewLead')
              | t: { members: ids().length }
          }}
        </p>
        <p class="note">{{ 'privacy.batches.maskedNote' | t }}</p>
        <app-masked-person-list [ids]="ids()" [label]="'privacy.batches.person' | t" />
      }
      @case (2) {
        <generic-textarea
          [label]="'privacy.batches.reason' | t"
          [required]="true"
          [rows]="3"
          [maxLength]="2000"
          [hint]="'privacy.batches.reasonHint' | t"
          [value]="reason()"
          (valueChange)="reason.set($event)"
        />
        <generic-callout tone="info">{{ 'privacy.batches.twoApprovers' | t }}</generic-callout>
      }
      @case (3) {
        <p>
          {{
            (ids().length === 1
              ? 'privacy.batches.createMessageOne'
              : 'privacy.batches.createMessage'
            ) | t: { members: ids().length }
          }}
        </p>
      }
    }

    <div class="actions">
      @if (step() < 3 && nextReason()) {
        <p class="reason">{{ nextReason() }}</p>
      }
      <generic-button variant="ghost" [disabled]="step() === 0" (click)="step.set(step() - 1)">
        {{ 'privacy.batches.back' | t }}
      </generic-button>
      @if (step() < 3) {
        <generic-button variant="secondary" [disabled]="!canNext()" (click)="step.set(step() + 1)">
          {{ 'privacy.batches.next' | t }}
        </generic-button>
      } @else {
        <generic-button variant="danger" [disabled]="!canWrite()" (click)="create()">
          {{ 'privacy.batches.create' | t }}
        </generic-button>
      }
    </div>

    <div class="title-row">
      <generic-title [level]="3">{{ 'privacy.batches.list' | t }}</generic-title>
      <app-help-hint [topic]="help.batches" />
    </div>
    @if (batches.error()) {
      <app-error-state
        [description]="'privacy.batches.loadError' | t"
        [retryLabel]="'common.actions.retry' | t"
        (retry)="batches.reload()"
      />
    } @else {
      <generic-table
        [columns]="columns()"
        [rows]="rows()"
        [pageSize]="8"
        [pageSizeOptions]="pager.sizes"
        [paginationLabels]="pager.labels()"
        [searchPlaceholder]="pager.search()"
        [rangeLabel]="pager.range()"
        [caption]="'privacy.batches.list' | t"
        [emptyMessage]="'privacy.batches.empty' | t"
      >
        <ng-template genericTableCell="stateName" let-row>
          <generic-badge
            [tone]="
              row['status'] === 'EXECUTED'
                ? 'success'
                : row['status'] === 'CANCELLED'
                  ? 'neutral'
                  : 'primary'
            "
          >
            {{ row['statusText'] }}
          </generic-badge>
        </ng-template>
        <ng-template genericTableCell="act" let-row>
          @if (row['canApprove']) {
            <generic-button
              size="sm"
              variant="secondary"
              [disabled]="!canWrite()"
              (click)="act(row['id'], row['number'], 'approve')"
            >
              {{ 'privacy.batches.approve' | t }}
            </generic-button>
          }
          @if (row['canExecute']) {
            <generic-button
              size="sm"
              variant="danger"
              [disabled]="!canWrite()"
              (click)="act(row['id'], row['number'], 'execute')"
            >
              {{ 'privacy.batches.execute' | t }}
            </generic-button>
          }
          @if (row['canCancel']) {
            <generic-button
              size="sm"
              variant="ghost"
              [disabled]="!canWrite()"
              (click)="act(row['id'], row['number'], 'cancel')"
            >
              {{ 'privacy.batches.cancel' | t }}
            </generic-button>
          }
        </ng-template>
      </generic-table>
    }
    <app-confirm-flow-dialog [flow]="flow" />
  `,
  styleUrl: './batches-tab.component.css',
})
export class BatchesTabComponent {
  protected readonly pager = inject(PrivacyPager);
  protected readonly help = PRIVACY_HELP_TOPICS;
  private readonly api = inject(PrivacyConsoleApi);
  private readonly i18n = inject(I18nPort);
  private readonly permissions = inject(PermissionsService);
  protected readonly flow = createConfirmFlow();

  protected readonly batches = this.api.batchesResource();

  protected readonly step = signal(0);
  protected readonly people = signal<readonly Person[]>([]);
  protected readonly reason = signal('');

  protected readonly canWrite = computed(() => this.permissions.can('executeDataBatches'));

  protected readonly ids = computed(() => this.people().map(person => person.id));

  protected addPerson(person: Person): void {
    this.people.update(list =>
      list.some(item => item.id === person.id) ? list : [...list, person],
    );
  }

  protected removePerson(id: string): void {
    this.people.update(list => list.filter(person => person.id !== id));
  }

  /** Why "Siguiente" is grey, so the step never stalls without a reason. */
  protected readonly nextReason = computed(() => {
    this.i18n.lang();
    if (this.canNext()) return '';
    return this.i18n.t(
      this.step() === 0 ? 'privacy.reasons.batchPeople' : 'privacy.reasons.batchReason',
    );
  });
  protected readonly canNext = computed(() => {
    if (this.step() === 0) return this.ids().length > 0;
    if (this.step() === 2) return this.reason().trim().length >= 5;
    return true;
  });

  protected readonly steps = computed<GenericStep[]>(() => {
    this.i18n.lang();
    return STEP_IDS.map(id => ({ id, label: this.i18n.t(`privacy.batches.steps.${id}`) }));
  });
  protected readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    return [
      { key: 'number', header: this.i18n.t('privacy.batches.number'), priority: 'primary' },
      { key: 'members', header: this.i18n.t('privacy.batches.members') },
      { key: 'approvalsText', header: this.i18n.t('privacy.batches.approvals') },
      { key: 'stateName', header: this.i18n.t('privacy.requests.status'), priority: 'primary' },
      { key: 'quarantine', header: this.i18n.t('privacy.batches.quarantineUntil') },
      { key: 'act', header: this.i18n.t('privacy.execution.actions') },
    ];
  });
  protected readonly rows = computed<GenericTableRow[]>(() => {
    this.i18n.lang();
    const now = Date.now();
    return (safeValue(this.batches) ?? []).map((batch: DataBatch) => {
      const closed = batch.status === 'EXECUTED' || batch.status === 'CANCELLED';
      const approved = batch.approvals >= batch.approvalsRequired;
      const waiting = batch.quarantineUntil
        ? new Date(batch.quarantineUntil).getTime() > now
        : false;
      return {
        id: batch.id,
        number: batch.number,
        members: batch.members.length,
        approvalsText: `${batch.approvals}/${batch.approvalsRequired}`,
        status: batch.status,
        statusText: this.statusText(batch.status),
        stateName: '',
        quarantine: batch.quarantineUntil
          ? new Date(batch.quarantineUntil).toLocaleString(this.i18n.locale())
          : '',
        act: '',
        canApprove: !closed && !approved,
        // After the second approval the quarantine runs; only when it ends the batch can run.
        canExecute: !closed && approved && !waiting,
        canCancel: !closed,
      };
    });
  });

  private statusText(status: string): string {
    const key = `privacy.batches.states.${status}`;
    const text = this.i18n.t(key);
    return text === key ? status : text;
  }

  protected create(): void {
    const body = { userIds: this.ids(), reason: this.reason().trim() };
    this.flow.ask({
      title: this.i18n.t('privacy.batches.create'),
      message: this.i18n.t(
        body.userIds.length === 1
          ? 'privacy.batches.createMessageOne'
          : 'privacy.batches.createMessage',
        { members: body.userIds.length },
      ),
      destructive: true,
      successKey: 'privacy.batches.created',
      run: confirmation => this.api.createBatch(body, confirmation),
      done: () => {
        this.step.set(0);
        this.people.set([]);
        this.reason.set('');
        this.batches.reload();
      },
    });
  }

  protected act(id: unknown, number: unknown, action: 'approve' | 'cancel' | 'execute'): void {
    this.flow.ask({
      title: this.i18n.t(`privacy.batches.${action}`),
      message: this.i18n.t(`privacy.batches.${action}Message`),
      // Executing is the irreversible one: the batch number must be typed.
      scopeToType: action === 'execute' ? String(number) : undefined,
      destructive: action !== 'approve',
      successKey: 'privacy.batches.updated',
      run: confirmation => this.api.batchAction(String(id), action, confirmation),
      done: () => this.batches.reload(),
    });
  }
}
