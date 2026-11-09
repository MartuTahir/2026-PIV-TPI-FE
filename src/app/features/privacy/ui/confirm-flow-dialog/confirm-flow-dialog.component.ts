import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import type { ConfirmFlow } from '../../data-access/confirm-flow';
import { StrongConfirmationDialogComponent } from '../strong-confirmation-dialog/strong-confirmation-dialog.component';

/** Binds a `ConfirmFlow` of a screen to the strong-confirmation dialog. */
@Component({
  selector: 'app-confirm-flow-dialog',
  standalone: true,
  imports: [StrongConfirmationDialogComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let request = flow().pending();
    <app-strong-confirmation-dialog
      [open]="request !== null"
      [title]="request?.title ?? ''"
      [message]="request?.message ?? ''"
      [scopeToType]="request?.scopeToType ?? ''"
      [destructive]="request?.destructive ?? false"
      [requiresTotp]="request?.requiresTotp ?? false"
      [confirmLabelKey]="request?.confirmLabelKey ?? 'privacy.confirm.confirm'"
      [busy]="flow().busy()"
      [error]="flow().error()"
      [totpMissing]="flow().totpMissing()"
      (confirmed)="flow().confirm($event)"
      (cancelled)="flow().cancel()"
    />
  `,
})
export class ConfirmFlowDialogComponent {
  readonly flow = input.required<ConfirmFlow>();
}
