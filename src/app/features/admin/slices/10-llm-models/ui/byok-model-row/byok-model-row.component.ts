import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { GenericCheckbox, GenericSelect, GenericSelectOption } from '@2026-p4-fe/ui';

import { LocalDateTimePipe } from '../../../../../../core/format';
import { I18nPort, TPipe } from '../../../../../../core/i18n';
import {
  PROBE_MODES,
  ProbeMode,
  RETENTION_CLASSES,
  RetentionClass,
  retentionClassOf,
} from '../../../../../../core/models/llm-retention.model';
import { isUuid } from '../../../11-admin-audit/data-access/audit-entry.view';
import { ByokMarkField } from '../../data-access/byok-model-groups';
import { ByokModel } from '../../data-access/byok-models.models';

/**
 * One model of the "Modelos BYOK" section: the provider (name and host the student's key goes to),
 * the two functions it may serve, how the provider retains what it receives, how a student's key
 * is checked and whether the admin accepts the model for the Assisted and Agent levels. It only
 * edits the draft through its outputs.
 */
@Component({
  selector: 'app-byok-model-row',
  imports: [GenericCheckbox, GenericSelect, LocalDateTimePipe, TPipe],
  templateUrl: './byok-model-row.component.html',
  styleUrl: './byok-model-row.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ByokModelRowComponent {
  private readonly i18n = inject(I18nPort);

  readonly model = input.required<ByokModel>();
  /** A save is in flight or the person cannot change the catalog. */
  readonly disabled = input(false);
  /** The function marks this screen shows: the Tutor page has no say on the code agent's. */
  readonly marks = input<readonly ByokMarkField[]>(['tutorEnabled', 'codeAgentEnabled']);

  readonly tutorChange = output<boolean>();
  readonly codeAgentChange = output<boolean>();
  readonly retentionChange = output<RetentionClass>();
  readonly probeModeChange = output<ProbeMode>();
  readonly acceptedChange = output<boolean>();

  /** Provider name from the backend, or its id while it is missing. */
  protected readonly providerName = computed(() => {
    const { providerLabel, provider } = this.model();
    return providerLabel !== undefined && providerLabel.trim() !== '' ? providerLabel : provider;
  });
  protected readonly retention = computed(() => retentionClassOf(this.model().retentionClass));

  protected readonly retentionOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return RETENTION_CLASSES.map(value => ({
      value,
      label: this.i18n.t(`admin.llm.functions.byok.retention.options.${value}`),
    }));
  });

  protected readonly probeOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return PROBE_MODES.map(value => ({
      value,
      label: this.i18n.t(`admin.llm.functions.byok.probe.options.${value}`),
    }));
  });

  /** Who accepted it, only when the backend names a person (a bare id says nothing to the admin). */
  protected readonly acceptedBy = computed(() => {
    const by = this.model().acceptedBy;
    return by && !isUuid(by) ? by : null;
  });

  protected onRetention(value: string | undefined): void {
    if (value) this.retentionChange.emit(retentionClassOf(value));
  }

  protected onProbe(value: string | undefined): void {
    if (value && (PROBE_MODES as readonly string[]).includes(value)) {
      this.probeModeChange.emit(value as ProbeMode);
    }
  }
}
