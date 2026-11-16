import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';

import { GenericButton, GenericInput } from '@2026-p4-fe/ui';

import { ErrorStateComponent } from '../../../../../core/ui/error-state/error-state.component';
import { I18nPort, TPipe } from '../../../../../core/i18n';
import { PermissionsService } from '../../../../../core/services/permissions.service';
import { createConfirmFlow } from '../../../data-access/confirm-flow';
import { PrivacyConsoleApi } from '../../../data-access/privacy-console.api';
import { ConfirmFlowDialogComponent } from '../../../ui/confirm-flow-dialog/confirm-flow-dialog.component';
import { MaskedPersonListComponent } from '../../../ui/masked-person-list/masked-person-list.component';
import { safeValue } from '../../../data-access/safe-value';

/** The least days of inactivity the back end accepts. */
const MIN_DAYS = 30;

/**
 * Inactivity with notice: who has not signed in for N days (a preview, never names), sending the
 * warnings, and the batch of the accounts whose warning was delivered. No account is removed for
 * inactivity without a delivered warning, and the batch still needs two approvers and a quarantine.
 */
@Component({
  selector: 'app-privacy-inactivity-tab',
  standalone: true,
  imports: [
    ConfirmFlowDialogComponent,
    ErrorStateComponent,
    GenericButton,
    GenericInput,
    MaskedPersonListComponent,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p class="lead">{{ 'privacy.inactivity.previewWhat' | t }}</p>

    <div class="bar">
      <generic-input
        type="number"
        [label]="'privacy.inactivity.days' | t"
        [hint]="'privacy.inactivity.daysHint' | t: { min: minDays }"
        [error]="daysValid() ? '' : ('privacy.inactivity.daysInvalid' | t: { min: minDays })"
        [value]="rawDays()"
        (valueChange)="rawDays.set($event)"
      />
      <generic-button variant="secondary" [disabled]="!daysValid()" (click)="load()">
        {{ 'privacy.inactivity.preview' | t }}
      </generic-button>
    </div>

    @if (preview.error()) {
      <app-error-state
        [description]="'privacy.inactivity.loadError' | t"
        [retryLabel]="'common.actions.retry' | t"
        (retry)="preview.reload()"
      />
    } @else if (queried() !== null) {
      <p>
        {{
          (accounts().length === 1 ? 'privacy.inactivity.foundOne' : 'privacy.inactivity.found')
            | t: { count: accounts().length, days: queried() ?? 0 }
        }}
      </p>
      <p class="note">{{ 'privacy.inactivity.maskedNote' | t }}</p>
      <app-masked-person-list [ids]="ids()" [label]="'privacy.batches.person' | t" />
      <ul class="what">
        <li>{{ 'privacy.inactivity.warnWhat' | t }}</li>
        <li>{{ 'privacy.inactivity.batchWhat' | t }}</li>
      </ul>
      <div class="actions">
        @if (canWrite() && accounts().length === 0) {
          <p class="reason">{{ 'privacy.reasons.nobodyToWarn' | t }}</p>
        }
        <generic-button
          variant="primary"
          [disabled]="!canWrite() || accounts().length === 0"
          (click)="warn()"
        >
          {{ 'privacy.inactivity.warn' | t }}
        </generic-button>
        <generic-button variant="danger" [disabled]="!canWrite()" (click)="batch()">
          {{ 'privacy.inactivity.batch' | t }}
        </generic-button>
      </div>
      <p class="note">{{ 'privacy.inactivity.noWarningNoRemoval' | t }}</p>
    }
    <app-confirm-flow-dialog [flow]="flow" />
  `,
  styleUrl: './inactivity-tab.component.css',
})
export class InactivityTabComponent {
  private readonly api = inject(PrivacyConsoleApi);
  private readonly i18n = inject(I18nPort);
  private readonly permissions = inject(PermissionsService);
  protected readonly flow = createConfirmFlow();
  protected readonly minDays = MIN_DAYS;

  protected readonly rawDays = signal('180');
  /** The days the preview was asked for; nothing is read before the person asks. */
  protected readonly queried = signal<number | null>(null);
  protected readonly preview = this.api.inactivePreviewResource(this.queried);

  protected readonly days = computed(() => Number(this.rawDays()));
  protected readonly daysValid = computed(
    () => Number.isInteger(this.days()) && this.days() >= MIN_DAYS,
  );
  protected readonly accounts = computed(() => safeValue(this.preview) ?? []);
  protected readonly ids = computed(() => this.accounts().map(account => account.userId));
  protected readonly canWrite = computed(() => this.permissions.can('executeDataBatches'));

  /** Asking again for the same days reads the list again instead of showing the old one. */
  protected load(): void {
    if (this.queried() === this.days()) this.preview.reload();
    else this.queried.set(this.days());
  }

  protected warn(): void {
    const days = this.queried();
    if (days === null) return;
    this.flow.ask({
      title: this.i18n.t('privacy.inactivity.warn'),
      message: this.i18n.t(
        this.accounts().length === 1
          ? 'privacy.inactivity.warnMessageOne'
          : 'privacy.inactivity.warnMessage',
        { count: this.accounts().length },
      ),
      successKey: 'privacy.inactivity.warned',
      run: confirmation => this.api.warnInactive(days, confirmation),
    });
  }

  protected batch(): void {
    this.flow.ask({
      title: this.i18n.t('privacy.inactivity.batch'),
      message: this.i18n.t('privacy.inactivity.batchMessage'),
      destructive: true,
      successKey: 'privacy.inactivity.batched',
      run: confirmation => this.api.batchInactive(confirmation),
    });
  }
}
