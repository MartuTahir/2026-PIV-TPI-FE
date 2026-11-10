import { tap } from 'rxjs';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericCheckbox,
  GenericOptionCards,
  GenericSelect,
  GenericTextarea,
  GenericTitle,
  type GenericOptionCard,
  type GenericSelectOption,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { createConfirmFlow } from '../../data-access/confirm-flow';
import { PrivacyApi } from '../../data-access/privacy.api';
import {
  DEADLINE_BY_TYPE,
  EMPTY_DRAFT,
  RECTIFIABLE_FIELDS,
  fieldId,
  FORM_TYPES,
  draftProblems,
  needsReason,
  needsValue,
  toCreateBody,
  usesScope,
  type RequestDraft,
} from '../../data-access/request-form.model';
import {
  REQUESTER_TYPES,
  RESPONSE_CHANNELS,
  type DataRequest,
  type PrivacyRequestType,
  type RequesterType,
  type ResponseChannel,
  type Term,
} from '../../data-access/privacy.models';
import { AppliedTermsTableComponent } from '../../ui/applied-terms-table/applied-terms-table.component';
import { ConfirmFlowDialogComponent } from '../../ui/confirm-flow-dialog/confirm-flow-dialog.component';
import { ScopePickerComponent } from '../../ui/scope-picker/scope-picker.component';
import {
  EvidenceUploadComponent,
  type EvidenceValue,
} from '../../ui/evidence-upload/evidence-upload.component';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import { PRIVACY_HELP_TOPICS } from '../../help-topics';

/**
 * Form to exercise a right. It shows the deadline of each type before choosing, hides what does not
 * apply (access never has a scope), asks the reason only where it is mandatory, and, before sending,
 * the person confirms a plain summary and then the double confirmation. For an erasure it shows
 * what happens to each category with the terms of the institution.
 */
@Component({
  selector: 'app-privacy-request-form',
  standalone: true,
  imports: [
    AppliedTermsTableComponent,
    ConfirmFlowDialogComponent,
    EvidenceUploadComponent,
    GenericButton,
    GenericCallout,
    GenericCheckbox,
    GenericOptionCards,
    GenericSelect,
    GenericTextarea,
    GenericTitle,
    HelpHintComponent,
    ScopePickerComponent,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './request-form.component.html',
  styleUrl: './request-form.component.css',
})
export class RequestFormComponent {
  protected readonly help = PRIVACY_HELP_TOPICS;

  protected readonly evidence = computed<EvidenceValue | null>(() => {
    const { evidenceRef, evidenceName } = this.draft();
    return evidenceRef ? { id: evidenceRef, name: evidenceName } : null;
  });
  private readonly api = inject(PrivacyApi);
  private readonly i18n = inject(I18nPort);
  protected readonly flow = createConfirmFlow();

  /** Terms published by the institution: the erasure table and the scope options. */
  readonly terms = input<readonly Term[] | undefined>();
  /** Types with an open request; only one open request per type is allowed. */
  readonly openTypes = input<ReadonlySet<PrivacyRequestType>>(new Set());
  /** The number of the open request of each blocked type. */
  readonly openNumbers = input<ReadonlyMap<PrivacyRequestType, string>>(new Map());

  /** Why each blocked option is grey: one line per type, with the request that blocks it. */
  protected readonly blockedNotes = computed(() => {
    this.i18n.lang();
    return [...this.openNumbers()].map(([type, number]) =>
      this.i18n.t('privacy.form.blockedType', {
        type: this.i18n.t(`privacy.types.${type}.title`),
        number,
      }),
    );
  });
  readonly created = output<DataRequest>();

  protected readonly draft = signal<RequestDraft>(EMPTY_DRAFT);
  protected readonly showProblems = signal(false);

  protected readonly problems = computed(() => draftProblems(this.draft()));
  protected readonly usesScope = computed(() => usesScope(this.draft().type));
  protected readonly needsReason = computed(() => needsReason(this.draft().type));
  protected readonly needsValue = computed(() => needsValue(this.draft().type));
  protected readonly isErasure = computed(() => this.draft().type === 'ERASURE');
  protected readonly alreadyOpen = computed(() => {
    const type = this.draft().type;
    return type !== '' && this.openTypes().has(type);
  });

  protected readonly typeCards = computed<GenericOptionCard[]>(() => {
    this.i18n.lang();
    return FORM_TYPES.map(type => {
      const deadline = DEADLINE_BY_TYPE[type];
      return {
        value: type,
        title: this.i18n.t(`privacy.types.${type}.title`),
        description: `${this.i18n.t(`privacy.types.${type}.description`)} ${this.i18n.t(
          `privacy.form.deadline.${deadline.kind}`,
          { days: deadline.days },
        )}`,
        disabled: this.openTypes().has(type),
      };
    });
  });

  protected readonly requesterOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return REQUESTER_TYPES.map(value => ({
      value,
      label: this.i18n.t(`privacy.requesters.${value}`),
      disabled: value === 'HEIR' && this.draft().type !== 'ACCESS',
    }));
  });

  protected readonly fieldOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return RECTIFIABLE_FIELDS.map(field => ({
      value: fieldId(field),
      label: this.i18n.t(`privacy.fields.${field.dataKey}.${field.fieldName}`),
    }));
  });

  protected readonly channelOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return RESPONSE_CHANNELS.map(value => ({
      value,
      label: this.i18n.t(`privacy.channels.${value}`),
    }));
  });

  protected patch(patch: Partial<RequestDraft>): void {
    this.draft.update(draft => ({ ...draft, ...patch }));
  }

  protected setType(value: string | undefined): void {
    const type = (value ?? '') as PrivacyRequestType | '';
    // A change of type drops what no longer applies, so nothing hidden is ever sent.
    this.patch({
      type,
      scopeDataKeys: [],
      acknowledged: false,
      requesterType:
        type === 'ACCESS'
          ? this.draft().requesterType
          : this.draft().requesterType === 'HEIR'
            ? 'SELF'
            : this.draft().requesterType,
    });
  }

  protected problem(name: string): string {
    return this.showProblems() && this.problems().includes(name as never)
      ? this.i18n.t(`privacy.form.problems.${name}`)
      : '';
  }

  protected submit(): void {
    this.showProblems.set(true);
    if (this.problems().length > 0 || this.alreadyOpen()) return;
    const draft = this.draft();
    this.flow.ask({
      title: this.i18n.t('privacy.form.confirmTitle'),
      message: this.i18n.t(`privacy.types.${draft.type}.confirm`),
      destructive: draft.type === 'ERASURE',
      confirmLabelKey: 'privacy.form.send',
      successKey: 'privacy.form.sent',
      run: confirmation =>
        this.api
          .create(toCreateBody(draft, confirmation))
          .pipe(tap(request => this.created.emit(request))),
      done: () => {
        this.draft.set(EMPTY_DRAFT);
        this.showProblems.set(false);
      },
    });
  }

  protected asRequester(value: string): RequesterType {
    return value as RequesterType;
  }

  protected asChannel(value: string): ResponseChannel {
    return value as ResponseChannel;
  }
}
