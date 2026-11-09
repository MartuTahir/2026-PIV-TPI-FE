import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCheckbox,
  GenericInput,
  GenericOptionCards,
  GenericStepper,
  GenericTable,
  GenericTableCell,
  type GenericOptionCard,
  type GenericStep,
  type GenericTableColumn,
  type GenericTableRow,
} from '@2026-p4-fe/ui';

import { ErrorStateComponent } from '../../../../../core/ui/error-state/error-state.component';
import { I18nPort, TPipe } from '../../../../../core/i18n';
import { PermissionsService } from '../../../../../core/services/permissions.service';
import { createConfirmFlow } from '../../../data-access/confirm-flow';
import { PrivacyConsoleApi } from '../../../data-access/privacy-console.api';
import type { BatchScope, DataBatch, PrivacyScope } from '../../../data-access/privacy.models';
import { ConfirmFlowDialogComponent } from '../../../ui/confirm-flow-dialog/confirm-flow-dialog.component';

const SCOPES: readonly BatchScope[] = ['COHORT', 'COURSE', 'GROUP', 'INSTITUTION'];
const STEP_IDS = ['scope', 'preview', 'review', 'confirm', 'approval', 'quarantine'] as const;

/**
 * Batch erasure in six steps: scope, preview, review, confirmation, second approval and quarantine.
 * The first four are the creation wizard; the last two follow in the list. "Whole institution" asks
 * to type the institution name, and a batch of ten people or with category C needs a second admin.
 * TODO(PR 3): the batch contract and its numbers are mocked.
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
    GenericCheckbox,
    GenericInput,
    GenericOptionCards,
    GenericStepper,
    GenericTable,
    GenericTableCell,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <generic-callout tone="warning">{{ 'privacy.batches.lead' | t }}</generic-callout>

    <generic-stepper [steps]="steps()" [currentIndex]="step()" [readonly]="true" />

    @switch (step()) {
      @case (0) {
        <generic-option-cards
          name="privacy-batch-scope"
          [label]="'privacy.batches.scope' | t"
          [options]="scopeCards()"
          [value]="batchScope()"
          (valueChange)="batchScope.set($any($event ?? 'COHORT'))"
        />
      }
      @case (1) {
        <p>{{ 'privacy.batches.previewLead' | t: { members: previewMembers() } }}</p>
        <p class="note">{{ 'privacy.batches.maskedNote' | t }}</p>
      }
      @case (2) {
        <generic-checkbox
          [label]="'privacy.batches.includesC' | t"
          [description]="'privacy.batches.includesCHint' | t"
          [checked]="includesC()"
          (checkedChange)="includesC.set($event)"
        />
        <p>
          {{
            (needsSecond() ? 'privacy.batches.needsSecond' : 'privacy.batches.singleApproval') | t
          }}
        </p>
        @if (batchScope() === 'INSTITUTION') {
          <generic-callout tone="danger">
            {{ 'privacy.batches.institutionWarning' | t }}
          </generic-callout>
        }
      }
      @case (3) {
        <generic-input
          [label]="'privacy.batches.name' | t"
          [required]="true"
          [hint]="'privacy.batches.nameHint' | t"
          [value]="name()"
          (valueChange)="name.set($event)"
        />
      }
    }

    <div class="actions">
      <generic-button variant="ghost" [disabled]="step() === 0" (click)="step.set(step() - 1)">
        {{ 'privacy.batches.back' | t }}
      </generic-button>
      @if (step() < 3) {
        <generic-button variant="secondary" (click)="step.set(step() + 1)">
          {{ 'privacy.batches.next' | t }}
        </generic-button>
      } @else {
        <generic-button
          variant="danger"
          [disabled]="!canWrite() || !name().trim()"
          (click)="create()"
        >
          {{ 'privacy.batches.create' | t }}
        </generic-button>
      }
    </div>

    <h3>{{ 'privacy.batches.list' | t }}</h3>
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
            {{ 'privacy.batches.states.' + row['status'] | t }}
          </generic-badge>
        </ng-template>
        <ng-template genericTableCell="act" let-row>
          @if (row['status'] === 'AWAITING_APPROVAL') {
            <generic-button
              size="sm"
              variant="secondary"
              [disabled]="!canWrite()"
              (click)="act(row['id'], row['batchName'], 'approve')"
            >
              {{ 'privacy.batches.approve' | t }}
            </generic-button>
          }
          @if (row['status'] === 'QUARANTINE') {
            <generic-button
              size="sm"
              variant="danger"
              [disabled]="!canWrite()"
              (click)="act(row['id'], row['batchName'], 'execute')"
            >
              {{ 'privacy.batches.execute' | t }}
            </generic-button>
          }
          @if (row['status'] === 'AWAITING_APPROVAL' || row['status'] === 'QUARANTINE') {
            <generic-button
              size="sm"
              variant="ghost"
              [disabled]="!canWrite()"
              (click)="act(row['id'], row['batchName'], 'cancel')"
            >
              {{ 'privacy.batches.cancel' | t }}
            </generic-button>
          }
        </ng-template>
      </generic-table>
    }
    <app-confirm-flow-dialog [flow]="flow" />
  `,
  styles: `
    .actions {
      display: flex;
      justify-content: flex-end;
      gap: var(--space-2, 0.5rem);
      margin-block: var(--space-4, 1rem);
    }
    .note {
      color: var(--tpi-text-secondary);
    }
    h3 {
      margin: var(--space-4, 1rem) 0 var(--space-2, 0.5rem);
    }
  `,
})
export class BatchesTabComponent {
  private readonly api = inject(PrivacyConsoleApi);
  private readonly i18n = inject(I18nPort);
  private readonly permissions = inject(PermissionsService);
  protected readonly flow = createConfirmFlow();

  readonly scope = input<PrivacyScope>('admin');
  protected readonly batches = this.api.batchesResource(this.scope);

  protected readonly step = signal(0);
  protected readonly batchScope = signal<BatchScope>('COHORT');
  protected readonly includesC = signal(false);
  protected readonly name = signal('');

  protected readonly canWrite = computed(() => this.permissions.can('executeDataBatches'));
  // TODO(PR 3): the preview counts come from the back end; these mirror the mock.
  protected readonly previewMembers = computed(() =>
    this.batchScope() === 'INSTITUTION' ? 480 : 24,
  );
  protected readonly needsSecond = computed(() => this.previewMembers() >= 10 || this.includesC());

  protected readonly steps = computed<GenericStep[]>(() => {
    this.i18n.lang();
    return STEP_IDS.map(id => ({ id, label: this.i18n.t(`privacy.batches.steps.${id}`) }));
  });
  protected readonly scopeCards = computed<GenericOptionCard[]>(() => {
    this.i18n.lang();
    return SCOPES.map(value => ({
      value,
      title: this.i18n.t(`privacy.batches.scopes.${value}.title`),
      description: this.i18n.t(`privacy.batches.scopes.${value}.description`),
    }));
  });
  protected readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    return [
      { key: 'batchName', header: this.i18n.t('privacy.batches.name'), priority: 'primary' },
      { key: 'scopeName', header: this.i18n.t('privacy.batches.scope') },
      { key: 'members', header: this.i18n.t('privacy.batches.members') },
      { key: 'stateName', header: this.i18n.t('privacy.requests.status'), priority: 'primary' },
      { key: 'act', header: this.i18n.t('privacy.execution.actions') },
    ];
  });
  protected readonly rows = computed<GenericTableRow[]>(() => {
    this.i18n.lang();
    return (this.batches.value() ?? []).map((batch: DataBatch) => ({
      id: batch.id,
      batchName: batch.name,
      scopeName: this.i18n.t(`privacy.batches.scopes.${batch.scope}.title`),
      members: batch.members,
      status: batch.status,
      stateName: '',
      act: '',
    }));
  });

  protected create(): void {
    const scope = this.scope();
    const body = {
      name: this.name().trim(),
      scope: this.batchScope(),
      includesCategoryC: this.includesC(),
    };
    this.flow.ask({
      title: this.i18n.t('privacy.batches.create'),
      message: this.i18n.t('privacy.batches.createMessage', { members: this.previewMembers() }),
      scopeToType: body.name,
      destructive: true,
      successKey: 'privacy.batches.created',
      run: confirmation => this.api.createBatch(scope, body, confirmation),
      done: () => {
        this.step.set(0);
        this.name.set('');
        this.includesC.set(false);
        this.batches.reload();
      },
    });
  }

  protected act(id: unknown, name: unknown, action: 'approve' | 'cancel' | 'execute'): void {
    const scope = this.scope();
    this.flow.ask({
      title: this.i18n.t(`privacy.batches.${action}`),
      message: this.i18n.t(`privacy.batches.${action}Message`),
      // Approving is a step; cancelling and executing are the irreversible ones.
      scopeToType: action === 'approve' ? undefined : String(name),
      destructive: action !== 'approve',
      successKey: 'privacy.batches.updated',
      run: confirmation => this.api.batchAction(scope, String(id), action, confirmation),
      done: () => this.batches.reload(),
    });
  }
}
