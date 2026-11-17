import { ChangeDetectionStrategy, Component, inject, viewChild } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';

import { GenericConfirmModal } from '@2026-p4-fe/ui';

import { ReviewAuthoringWorkbenchComponent } from '../../ui/review-authoring-workbench/review-authoring-workbench.component';
import { LeaveConfirmable } from '../../../../../core/guards/unsaved-changes.guard';
import { injectHeldNavigation } from '../../../data-access/held-navigation';
import { readChallengeAuthoringContext } from '../../../utils/challenge-authoring-context.util';

/** Wrapper that exposes the VPCR authoring workbench as a route page. */
@Component({
  selector: 'app-review-challenge-authoring-page',
  standalone: true,
  imports: [ReviewAuthoringWorkbenchComponent, GenericConfirmModal],
  template: `
    <app-review-authoring-workbench [challengeId]="challengeId()" (back)="back()" />
    @if (pendingLeave()) {
      <generic-confirm-modal
        destructive
        [open]="true"
        [title]="'vpcr.authoring.unsavedTitle' | t"
        [message]="'vpcr.authoring.unsavedMessage' | t"
        [confirmLabel]="'vpcr.authoring.leave' | t"
        [cancelLabel]="'vpcr.authoring.stay' | t"
        (confirmed)="confirmLeave()"
        (cancelled)="cancelLeave()"
      />
    }
  `,
  styles: [``],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReviewChallengeAuthoringPageComponent implements LeaveConfirmable {
  readonly challengeId = this.route.snapshot.paramMap.get('challengeId') ?? '';
  readonly workbench = viewChild(ReviewAuthoringWorkbenchComponent);
  readonly pendingLeave = this.leave.pending;

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly leave = injectHeldNavigation();

  back(): void {
    const context = readChallengeAuthoringContext(this.route.snapshot.queryParamMap);
    const target = context.returnUrl ?? '/courses';
    void this.leave.runUnguarded(() => this.router.navigateByUrl(target));
  }

  canLeave(targetUrl: string): boolean {
    if (this.leave.isBypassed() || !this.workbench()?.dirty()) return true;
    if (this.leave.hold(targetUrl)) return false;
    return false;
  }

  confirmLeave(): void {
    this.leave.confirm();
  }

  cancelLeave(): void {
    this.leave.cancel();
  }
}
