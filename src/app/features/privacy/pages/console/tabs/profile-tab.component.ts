import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericInput,
  GenericSelect,
  GenericTitle,
  type GenericSelectOption,
} from '@2026-p4-fe/ui';

import { ErrorStateComponent } from '../../../../../core/ui/error-state/error-state.component';
import { I18nPort, TPipe } from '../../../../../core/i18n';
import { PermissionsService } from '../../../../../core/services/permissions.service';
import { createConfirmFlow } from '../../../data-access/confirm-flow';
import { PrivacyConsoleApi } from '../../../data-access/privacy-console.api';
import type { PrivacyProfile, PrivacyScope } from '../../../data-access/privacy.models';
import { AaipLegendComponent } from '../../../ui/aaip-legend/aaip-legend.component';
import { ConfirmFlowDialogComponent } from '../../../ui/confirm-flow-dialog/confirm-flow-dialog.component';
import { safeValue } from '../../../data-access/safe-value';

type RequiredField = 'legalName' | 'address' | 'dataContact';
const REQUIRED: readonly RequiredField[] = ['legalName', 'address', 'dataContact'];
const FIELD_LABELS: Record<RequiredField, string> = {
  legalName: 'legalName',
  address: 'address',
  dataContact: 'contact',
};

/** A profile with nothing in it: the GET answers null or an empty body before the first save. */
function isEmptyProfile(profile: PrivacyProfile | null | undefined): boolean {
  if (!profile) return true;
  return !(
    Boolean(profile.legalName?.trim()) ||
    Boolean(profile.address?.trim()) ||
    Boolean(profile.dataContact?.trim()) ||
    profile.aaipRegistration?.trim()
  );
}

/** The same profile always gives the same text, whatever is null, empty or missing. */
function normalize(profile: PrivacyProfile | null | undefined): string {
  return JSON.stringify([
    profile?.role ?? 'CONTROLLER',
    profile?.legalName?.trim() ?? '',
    profile?.address?.trim() ?? '',
    profile?.dataContact?.trim() ?? '',
    profile?.aaipRegistration?.trim() ?? '',
  ]);
}

/**
 * Privacy profile: who holds the database, where, how to reach them and the AAIP registration.
 * It feeds the legend people read where they exercise their rights. An empty registration is shown
 * as "not registered, procedure pending".
 */
@Component({
  selector: 'app-privacy-profile-tab',
  standalone: true,
  imports: [
    AaipLegendComponent,
    ConfirmFlowDialogComponent,
    ErrorStateComponent,
    GenericButton,
    GenericCallout,
    GenericInput,
    GenericSelect,
    GenericTitle,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (profile.error()) {
      <app-error-state
        [description]="'privacy.profile.loadError' | t"
        [retryLabel]="'common.actions.retry' | t"
        (retry)="profile.reload()"
      />
    } @else {
      @if (neverSaved()) {
        <generic-callout tone="info">{{ 'privacy.profile.empty' | t }}</generic-callout>
      }
      <div class="form">
        <generic-select
          [label]="'privacy.profile.role' | t"
          [options]="roleOptions()"
          [disabled]="!canWrite()"
          [value]="draft().role ?? 'CONTROLLER'"
          (valueChange)="patch({ role: $event })"
        />
        <generic-input
          [label]="'privacy.profile.legalName' | t"
          [required]="true"
          [disabled]="!canWrite()"
          [error]="fieldError('legalName')"
          [value]="draft().legalName ?? ''"
          (valueChange)="patch({ legalName: $event })"
        />
        <div role="list" class="role-help wide">
          @for (option of ['CONTROLLER', 'PROCESSOR']; track option) {
            <p role="listitem" [class.current]="(draft().role ?? 'CONTROLLER') === option">
              {{ 'privacy.profile.roleHelp.' + option | t }}
            </p>
          }
        </div>
        <generic-input
          class="wide"
          [label]="'privacy.profile.address' | t"
          [required]="true"
          [disabled]="!canWrite()"
          [error]="fieldError('address')"
          [value]="draft().address ?? ''"
          (valueChange)="patch({ address: $event })"
        />
        <generic-input
          [label]="'privacy.profile.contact' | t"
          [required]="true"
          [disabled]="!canWrite()"
          [error]="fieldError('dataContact')"
          [hint]="'privacy.profile.contactHint' | t"
          [value]="draft().dataContact ?? ''"
          (valueChange)="patch({ dataContact: $event })"
        />
        <generic-input
          [label]="'privacy.profile.registration' | t"
          [disabled]="!canWrite()"
          [hint]="'privacy.profile.registrationHint' | t"
          [value]="draft().aaipRegistration ?? ''"
          (valueChange)="patch({ aaipRegistration: $event })"
        />
      </div>
      <div class="actions">
        @if (saveHint()) {
          <p class="save-hint">{{ saveHint() }}</p>
        }
        <generic-button
          variant="primary"
          [disabled]="!canWrite() || !valid() || !dirty()"
          (click)="save()"
        >
          {{ 'privacy.profile.save' | t }}
        </generic-button>
      </div>
      <generic-title [level]="3">{{ 'privacy.profile.preview' | t }}</generic-title>
      <app-aaip-legend [profile]="draft()" />
    }
    <app-confirm-flow-dialog [flow]="flow" />
  `,
  styleUrl: './profile-tab.component.css',
})
export class ProfileTabComponent {
  private readonly api = inject(PrivacyConsoleApi);
  private readonly i18n = inject(I18nPort);
  private readonly permissions = inject(PermissionsService);
  protected readonly flow = createConfirmFlow();

  readonly scope = input.required<PrivacyScope>();
  protected readonly profile = this.api.profileResource(this.scope);
  protected readonly draft = signal<PrivacyProfile>({});

  protected readonly canWrite = computed(() =>
    this.permissions.can(
      this.scope() === 'platform' ? 'writePlatformRetention' : 'writePrivacyProfile',
    ),
  );
  protected readonly valid = computed(() => {
    const draft = this.draft();
    return !!(draft.legalName?.trim() && draft.address?.trim() && draft.dataContact?.trim());
  });
  /** A profile that was never saved comes back empty or null: it is not "unchanged" nor an error. */
  protected readonly neverSaved = computed(
    () => this.profile.hasValue() && isEmptyProfile(this.profile.value()),
  );
  protected readonly dirty = computed(
    () => normalize(this.draft()) !== normalize(safeValue(this.profile)),
  );
  private readonly touched = signal<ReadonlySet<string>>(new Set());
  /** What still blocks the save, by name, so the button never goes grey without a reason. */
  private readonly missing = computed(() => {
    const draft = this.draft();
    return REQUIRED.filter(field => !String(draft[field] ?? '').trim());
  });
  protected readonly saveHint = computed(() => {
    this.i18n.lang();
    if (!this.canWrite()) return '';
    const missing = this.missing();
    if (missing.length > 0) {
      return this.i18n.t('privacy.profile.missing', {
        fields: missing
          .map(field => this.i18n.t(`privacy.profile.${FIELD_LABELS[field]}`))
          .join(', '),
      });
    }
    return this.dirty() ? '' : this.i18n.t('privacy.profile.nothingToSave');
  });

  protected fieldError(field: RequiredField): string {
    this.i18n.lang();
    return this.touched().has(field) && !String(this.draft()[field] ?? '').trim()
      ? this.i18n.t('privacy.profile.required')
      : '';
  }
  protected readonly roleOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return ['CONTROLLER', 'PROCESSOR'].map(value => ({
      value,
      label: this.i18n.t(`privacy.legend.roles.${value.toLowerCase()}`),
    }));
  });

  constructor() {
    effect(() => {
      const value = safeValue(this.profile);
      untracked(() => this.draft.set(value ?? {}));
    });
  }

  protected patch(patch: Partial<PrivacyProfile>): void {
    this.touched.update(set => new Set([...set, ...Object.keys(patch)]));
    this.draft.update(draft => ({ ...draft, ...patch }));
  }

  protected save(): void {
    const scope = this.scope();
    this.flow.ask({
      title: this.i18n.t('privacy.profile.save'),
      message: this.i18n.t('privacy.profile.saveMessage'),
      successKey: 'privacy.profile.saved',
      run: confirmation =>
        this.api.saveProfile(
          scope,
          { ...this.draft(), role: this.draft().role ?? 'CONTROLLER' },
          confirmation,
        ),
      done: () => this.profile.reload(),
    });
  }
}
