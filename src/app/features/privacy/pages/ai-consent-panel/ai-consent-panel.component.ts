import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';

import { GenericButton, GenericCallout, GenericSwitch } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { createConfirmFlow } from '../../data-access/confirm-flow';
import { MyPrivacyStore } from '../../data-access/my-privacy.store';
import { PrivacyApi } from '../../data-access/privacy.api';
import { ConfirmFlowDialogComponent } from '../../ui/confirm-flow-dialog/confirm-flow-dialog.component';

/**
 * Consent to send content to an external AI provider. It starts withdrawn, until the person gives it
 * before first use. Withdrawing is the same as objecting to the transfer. The panel says what stops
 * working (tutor, pre-correction, outside moderation) and that it never changes a grade.
 */
@Component({
  selector: 'app-ai-consent-panel',
  standalone: true,
  imports: [ConfirmFlowDialogComponent, GenericButton, GenericCallout, GenericSwitch, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (failed()) {
      <generic-callout tone="danger" [live]="true">
        {{ 'privacy.ai.loadError' | t }}
        <generic-button size="sm" variant="secondary" (click)="store.aiConsent.reload()">
          {{ 'common.actions.retry' | t }}
        </generic-button>
      </generic-callout>
    }
    <p class="lead">{{ 'privacy.ai.lead' | t }}</p>
    <ul class="stops">
      <li>{{ 'privacy.ai.stops.tutor' | t }}</li>
      <li>{{ 'privacy.ai.stops.precorrection' | t }}</li>
      <li>{{ 'privacy.ai.stops.moderation' | t }}</li>
    </ul>
    <generic-callout tone="info">{{ 'privacy.ai.gradeNotice' | t }}</generic-callout>
    @for (key of [epoch()]; track key) {
      <generic-switch
        [label]="'privacy.ai.switch' | t"
        [hint]="(granted() ? 'privacy.ai.on' : 'privacy.ai.off') | t"
        [checked]="granted()"
        (checkedChange)="toggle($event)"
      />
    }
    <app-confirm-flow-dialog [flow]="flow" />
  `,
  styles: `
    .lead {
      margin: 0 0 var(--space-2, 0.5rem);
    }
    .stops {
      margin: 0 0 var(--space-4, 1rem);
      padding-inline-start: var(--space-5, 1.25rem);
    }
  `,
})
export class AiConsentPanelComponent {
  protected readonly store = inject(MyPrivacyStore);
  private readonly api = inject(PrivacyApi);
  private readonly i18n = inject(I18nPort);
  protected readonly flow = createConfirmFlow();

  protected readonly epoch = signal(0);
  protected readonly granted = computed(() => this.store.aiConsent.value()?.granted ?? false);
  protected readonly failed = computed(() => this.store.aiConsent.error() !== undefined);

  protected toggle(granted: boolean): void {
    const key = granted ? 'grant' : 'revoke';
    this.flow.ask({
      title: this.i18n.t(`privacy.ai.confirm.${key}.title`),
      message: this.i18n.t(`privacy.ai.confirm.${key}.message`),
      confirmLabelKey: `privacy.ai.confirm.${key}.button`,
      successKey: 'privacy.ai.saved',
      run: confirmation => this.api.setAiConsent(granted, confirmation),
      done: () => {
        this.store.aiConsent.reload();
        this.epoch.update(value => value + 1);
      },
      cancelled: () => this.epoch.update(value => value + 1),
    });
  }
}
