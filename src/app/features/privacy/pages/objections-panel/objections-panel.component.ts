import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';

import { GenericButton, GenericCallout, GenericSwitch } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { createConfirmFlow } from '../../data-access/confirm-flow';
import { PrivacyApi } from '../../data-access/privacy.api';
import { SEEDED_OBJECTIONS, type Objection } from '../../data-access/privacy.models';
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
        <generic-button size="sm" variant="secondary" (click)="reload()">
          {{ 'common.actions.retry' | t }}
        </generic-button>
      </generic-callout>
    }
    <ul class="list">
      @for (objection of objections(); track objection.functionCode + '-' + epoch()) {
        <li>
          <generic-switch
            [label]="'privacy.objections.items.' + objection.functionCode + '.title' | t"
            [hint]="'privacy.objections.items.' + objection.functionCode + '.hint' | t"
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
  private readonly api = inject(PrivacyApi);
  private readonly i18n = inject(I18nPort);
  protected readonly flow = createConfirmFlow();

  /** Bumped when a switch has to go back to what the server says. */
  protected readonly epoch = signal(0);
  /** The contract reads and writes the seeded functions one by one. */
  private readonly resources = SEEDED_OBJECTIONS.map(code => this.api.objectionResource(code));
  protected readonly objections = computed<Objection[]>(() =>
    SEEDED_OBJECTIONS.map(
      (code, index) => this.resources[index].value() ?? { functionCode: code, active: false },
    ),
  );
  protected readonly failed = computed(() =>
    this.resources.some(resource => resource.error() !== undefined),
  );

  protected reload(): void {
    this.resources.forEach(resource => resource.reload());
  }

  protected toggle(objection: Objection, active: boolean): void {
    const key = active ? 'on' : 'off';
    this.flow.ask({
      title: this.i18n.t(`privacy.objections.confirm.${key}.title`),
      message: this.i18n.t(`privacy.objections.confirm.${key}.message`, {
        name: this.i18n.t(`privacy.objections.items.${objection.functionCode}.title`),
      }),
      confirmLabelKey: `privacy.objections.confirm.${key}.button`,
      successKey: 'privacy.objections.saved',
      run: confirmation => this.api.setObjection(objection.functionCode, active, confirmation),
      done: () => {
        this.reload();
        this.epoch.update(value => value + 1);
      },
      cancelled: () => this.epoch.update(value => value + 1),
    });
  }
}
