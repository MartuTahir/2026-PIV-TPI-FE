import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import {
  GenericBadge,
  GenericCallout,
  GenericDataList,
  type GenericDataItem,
} from '@2026-p4-fe/ui';

import { ErrorStateComponent } from '../../../../../core/ui/error-state/error-state.component';
import { I18nPort, TPipe } from '../../../../../core/i18n';
import { PrivacyConsoleApi } from '../../../data-access/privacy-console.api';
import type { PrivacyScope } from '../../../data-access/privacy.models';

/**
 * Inactivity with notice: the preview of who would receive a warning and how the warnings went. No
 * account is removed for inactivity without a delivered warning. TODO(PR 3): read-only and mocked;
 * the run is started by the back end, never from here.
 */
@Component({
  selector: 'app-privacy-inactivity-tab',
  standalone: true,
  imports: [ErrorStateComponent, GenericBadge, GenericCallout, GenericDataList, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <generic-callout tone="info">{{ 'privacy.inactivity.lead' | t }}</generic-callout>
    @if (run.error()) {
      <app-error-state
        [description]="'privacy.inactivity.loadError' | t"
        [retryLabel]="'common.actions.retry' | t"
        (retry)="run.reload()"
      />
    } @else if (run.value(); as value) {
      <generic-badge tone="primary">
        {{ 'privacy.inactivity.states.' + value.status | t }}
      </generic-badge>
      <generic-data-list [items]="items()" [columns]="2" />
      @if (value.warningsBounced > 0) {
        <generic-callout tone="warning">
          {{ 'privacy.inactivity.bounced' | t: { count: value.warningsBounced } }}
        </generic-callout>
      }
    }
  `,
})
export class InactivityTabComponent {
  private readonly api = inject(PrivacyConsoleApi);
  private readonly i18n = inject(I18nPort);

  readonly scope = input.required<PrivacyScope>();
  protected readonly run = this.api.inactivityResource(this.scope);

  protected readonly items = computed<GenericDataItem[]>(() => {
    this.i18n.lang();
    const value = this.run.value();
    if (!value) return [];
    return [
      { label: this.i18n.t('privacy.inactivity.preview'), value: value.previewCount },
      { label: this.i18n.t('privacy.inactivity.sent'), value: value.warningsSent },
      { label: this.i18n.t('privacy.inactivity.bouncedLabel'), value: value.warningsBounced },
    ];
  });
}
