import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';

import { GenericButton, GenericCallout, GenericSwitch } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { createConfirmFlow } from '../../data-access/confirm-flow';
import { MyPrivacyStore } from '../../data-access/my-privacy.store';
import { PrivacyApi } from '../../data-access/privacy.api';
import type { Objection } from '../../data-access/privacy.models';
import { ConfirmFlowDialogComponent } from '../../ui/confirm-flow-dialog/confirm-flow-dialog.component';

/**
 * Seeded objections (study rhythm, ranking, non-essential notices): a switch applies at once, as the
 * terms promise ("whenever you want"), after the double confirmation. Only a free-text objection goes
 * through the inbox, from the request form.
 */
@Component({
  selector: 'app-objections-panel',
  standalone: true,
  imports: [ConfirmFlowDialogComponent, GenericButton, GenericCallout, GenericSwitch, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (failed()) {
      <generic-callout tone="danger" [live]="true">
        {{ 'privacy.objections.loadError' | t }}
        <generic-button size="sm" variant="secondary" (click)="store.objections.reload()">
          {{ 'common.actions.retry' | t }}
        </generic-button>
      </generic-callout>
    }
    <ul class="list">
      @for (objection of objections(); track objection.function + '-' + epoch()) {
        <li>
          <generic-switch
            [label]="'privacy.objections.items.' + objection.function + '.title' | t"
            [hint]="'privacy.objections.items.' + objection.function + '.hint' | t"
            [checked]="objection.active"
            (checkedChange)="toggle(objection, $event)"
          />
        </li>
      }
    </ul>
    <app-confirm-flow-dialog [flow]="flow" />
  `,
  styles: `
    .list {
      display: grid;
      gap: var(--space-4, 1rem);
      list-style: none;
      margin: 0;
      padding: 0;
    }
  `,
})
export class ObjectionsPanelComponent {
  protected readonly store = inject(MyPrivacyStore);
  private readonly api = inject(PrivacyApi);
  private readonly i18n = inject(I18nPort);
  protected readonly flow = createConfirmFlow();

  /** Bumped when a switch has to go back to what the server says. */
  protected readonly epoch = signal(0);
  protected readonly objections = computed(() => this.store.objections.value() ?? []);
  protected readonly failed = computed(() => this.store.objections.error() !== undefined);

  protected toggle(objection: Objection, active: boolean): void {
    const key = active ? 'on' : 'off';
    this.flow.ask({
      title: this.i18n.t(`privacy.objections.confirm.${key}.title`),
      message: this.i18n.t(`privacy.objections.confirm.${key}.message`, {
        name: this.i18n.t(`privacy.objections.items.${objection.function}.title`),
      }),
      confirmLabelKey: `privacy.objections.confirm.${key}.button`,
      successKey: 'privacy.objections.saved',
      run: confirmation => this.api.setObjection(objection.function, active, confirmation),
      done: () => {
        this.store.objections.reload();
        this.epoch.update(value => value + 1);
      },
      cancelled: () => this.epoch.update(value => value + 1),
    });
  }
}
