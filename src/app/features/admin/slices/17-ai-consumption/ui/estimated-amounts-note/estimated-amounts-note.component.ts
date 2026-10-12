import { ChangeDetectionStrategy, Component } from '@angular/core';

import { GenericCallout } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../../core/i18n';

/**
 * Notice every AI consumption screen shows: the costs are estimated from tokens and a price table,
 * so they may differ from the provider's invoice (the service marks every answer `estimated`).
 */
@Component({
  selector: 'app-estimated-amounts-note',
  standalone: true,
  imports: [GenericCallout, TPipe],
  template: `
    <generic-callout tone="info" [title]="'admin.aiConsumption.estimated.title' | t">
      <p>{{ 'admin.aiConsumption.estimated.body' | t }}</p>
    </generic-callout>
  `,
  styles: `
    :host {
      display: block;
    }
    p {
      margin: 0;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EstimatedAmountsNoteComponent {}
