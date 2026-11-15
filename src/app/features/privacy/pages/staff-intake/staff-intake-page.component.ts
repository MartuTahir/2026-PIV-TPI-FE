import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';

import { tap } from 'rxjs';

import {
  GenericButton,
  GenericCallout,
  GenericInput,
  GenericSelect,
  GenericTextarea,
  GenericTitle,
  type GenericSelectOption,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { createConfirmFlow } from '../../data-access/confirm-flow';
import { PrivacyApi } from '../../data-access/privacy.api';
import { FORM_TYPES, needsReason } from '../../data-access/request-form.model';
import {
  REQUESTER_TYPES,
  RESPONSE_CHANNELS,
  type DataRequest,
  type PrivacyRequestType,
  type RequesterType,
  type ResponseChannel,
} from '../../data-access/privacy.models';
import { ConfirmFlowDialogComponent } from '../../ui/confirm-flow-dialog/confirm-flow-dialog.component';
import {
  EvidenceUploadComponent,
  type EvidenceValue,
} from '../../ui/evidence-upload/evidence-upload.component';
import { PersonPickerComponent } from '../../ui/person-picker/person-picker.component';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Teaching staff register a request a person delivered in writing. They can only register and pass it
 * on: resolving belongs to the administrators. The date the person handed it in is declared here,
 * because the deadline runs from receipt, not from the day it was typed.
 */
@Component({
  selector: 'app-privacy-staff-intake-page',
  standalone: true,
  imports: [
    ConfirmFlowDialogComponent,
    EvidenceUploadComponent,
    GenericButton,
    GenericCallout,
    GenericInput,
    GenericSelect,
    GenericTextarea,
    GenericTitle,
    PersonPickerComponent,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <header>
        <generic-title [level]="1">{{ 'privacy.intake.title' | t }}</generic-title>
        <p class="lead">{{ 'privacy.intake.lead' | t }}</p>
      </header>
      <generic-callout tone="info">{{ 'privacy.intake.cannotResolve' | t }}</generic-callout>

      @if (registered(); as request) {
        <generic-callout tone="success" [live]="true">
          {{ 'privacy.intake.registered' | t: { number: request.number } }}
        </generic-callout>
      }

      <div class="grid">
        <app-person-picker
          scope="staff"
          [label]="'privacy.intake.person' | t"
          [hint]="'privacy.intake.personHint' | t"
          [error]="showErrors() && !personValid() ? ('privacy.intake.personInvalid' | t) : ''"
          [(value)]="userId"
        />
        <generic-select
          [label]="'privacy.intake.type' | t"
          [placeholder]="'privacy.choose' | t"
          [required]="true"
          [options]="typeOptions()"
          [value]="type()"
          [error]="showErrors() && !type() ? ('privacy.form.problems.type' | t) : ''"
          (valueChange)="type.set($any($event))"
        />
        <generic-select
          [label]="'privacy.intake.requester' | t"
          [options]="requesterOptions()"
          [value]="requester()"
          (valueChange)="requester.set($any($event))"
        />
        <generic-select
          [label]="'privacy.intake.channel' | t"
          [options]="channelOptions()"
          [value]="channel()"
          (valueChange)="channel.set($any($event))"
        />
        <generic-input
          type="date"
          [label]="'privacy.intake.receivedAt' | t"
          [required]="true"
          [hint]="'privacy.intake.receivedAtHint' | t"
          [error]="showErrors() && !dateValid() ? ('privacy.intake.dateInvalid' | t) : ''"
          [value]="receivedAt()"
          (valueChange)="receivedAt.set($event)"
        />
        <generic-input
          [label]="'privacy.intake.contact' | t"
          [hint]="'privacy.intake.contactHint' | t"
          [value]="contact()"
          (valueChange)="contact.set($event)"
        />
      </div>

      <generic-textarea
        [label]="'privacy.intake.reason' | t"
        [required]="needsReason(type())"
        [rows]="3"
        [maxLength]="2000"
        [error]="
          showErrors() && needsReason(type()) && reason().trim().length < 5
            ? ('privacy.form.problems.reason' | t)
            : ''
        "
        [value]="reason()"
        (valueChange)="reason.set($event)"
      />

      <app-evidence-upload
        [label]="'privacy.intake.evidence' | t"
        [hint]="'privacy.intake.evidenceHint' | t"
        [staff]="true"
        [userId]="userId()"
        [disabled]="!personValid()"
        [(value)]="evidence"
      />

      <div class="actions">
        <generic-button variant="primary" (click)="submit()">
          {{ 'privacy.intake.register' | t }}
        </generic-button>
      </div>
    </div>
    <app-confirm-flow-dialog [flow]="flow" />
  `,
  styleUrl: './staff-intake-page.component.css',
})
export class StaffIntakePageComponent {
  private readonly api = inject(PrivacyApi);
  private readonly i18n = inject(I18nPort);
  protected readonly flow = createConfirmFlow();
  protected readonly needsReason = needsReason;

  protected readonly userId = signal('');
  protected readonly type = signal<PrivacyRequestType | ''>('');
  protected readonly requester = signal<RequesterType>('SELF');
  protected readonly channel = signal<ResponseChannel>('OFFICIAL_CHANNEL');
  protected readonly receivedAt = signal('');
  protected readonly contact = signal('');
  protected readonly reason = signal('');
  protected readonly showErrors = signal(false);
  protected readonly registered = signal<DataRequest | null>(null);
  protected readonly evidence = signal<EvidenceValue | null>(null);

  protected readonly personValid = computed(() => UUID.test(this.userId()));
  /** The date must exist and not be in the future. */
  protected readonly dateValid = computed(() => {
    const value = this.receivedAt();
    return value !== '' && new Date(`${value}T00:00:00`).getTime() <= Date.now();
  });
  protected readonly valid = computed(
    () =>
      this.personValid() &&
      this.type() !== '' &&
      this.dateValid() &&
      (!needsReason(this.type()) || this.reason().trim().length >= 5),
  );

  protected readonly typeOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return FORM_TYPES.map(value => ({ value, label: this.i18n.t(`privacy.types.${value}.title`) }));
  });
  protected readonly requesterOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return REQUESTER_TYPES.map(value => ({
      value,
      label: this.i18n.t(`privacy.requesters.${value}`),
      disabled: value === 'HEIR' && this.type() !== 'ACCESS',
    }));
  });
  protected readonly channelOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return RESPONSE_CHANNELS.map(value => ({
      value,
      label: this.i18n.t(`privacy.channels.${value}`),
    }));
  });

  protected submit(): void {
    this.showErrors.set(true);
    const type = this.type();
    if (!this.valid() || type === '') return;
    this.flow.ask({
      title: this.i18n.t('privacy.intake.confirmTitle'),
      message: this.i18n.t('privacy.intake.confirmMessage'),
      confirmLabelKey: 'privacy.intake.register',
      successKey: 'privacy.intake.saved',
      run: confirmation =>
        this.api
          .staffIntake({
            userId: this.userId(),
            type,
            requesterType: this.requester(),
            responseChannel: this.channel(),
            declaredReceivedAt: new Date(`${this.receivedAt()}T00:00:00`).toISOString(),
            contact: this.contact().trim() || undefined,
            reason: this.reason().trim() || undefined,
            evidenceIds: this.evidence() ? [this.evidence()!.id] : undefined,
            confirmation,
          })
          .pipe(tap(request => this.registered.set(request))),
      done: () => {
        this.showErrors.set(false);
        this.userId.set('');
        this.type.set('');
        this.receivedAt.set('');
        this.contact.set('');
        this.reason.set('');
        this.evidence.set(null);
      },
    });
  }
}
