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
  GenericInput,
  GenericSelect,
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
    GenericInput,
    GenericSelect,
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
          [value]="draft().legalName ?? ''"
          (valueChange)="patch({ legalName: $event })"
        />
        <generic-input
          [label]="'privacy.profile.address' | t"
          [required]="true"
          [disabled]="!canWrite()"
          [value]="draft().address ?? ''"
          (valueChange)="patch({ address: $event })"
        />
        <generic-input
          [label]="'privacy.profile.contact' | t"
          [required]="true"
          [disabled]="!canWrite()"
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
        <generic-button
          variant="primary"
          [disabled]="!canWrite() || !valid() || !dirty()"
          (click)="save()"
        >
          {{ 'privacy.profile.save' | t }}
        </generic-button>
      </div>
      <h3>{{ 'privacy.profile.preview' | t }}</h3>
      <app-aaip-legend [profile]="draft()" />
    }
    <app-confirm-flow-dialog [flow]="flow" />
  `,
  styles: `
    .form {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(18rem, 1fr));
      gap: var(--space-4, 1rem);
    }
    .actions {
      display: flex;
      justify-content: flex-end;
      margin-block: var(--space-4, 1rem);
    }
  `,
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
  protected readonly dirty = computed(
    () => JSON.stringify(this.draft()) !== JSON.stringify(this.profile.value() ?? {}),
  );
  protected readonly roleOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return ['CONTROLLER', 'PROCESSOR'].map(value => ({
      value,
      label: this.i18n.t(`privacy.legend.roles.${value.toLowerCase()}`),
    }));
  });

  constructor() {
    effect(() => {
      const value = this.profile.value();
      untracked(() => this.draft.set(value ?? {}));
    });
  }

  protected patch(patch: Partial<PrivacyProfile>): void {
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
