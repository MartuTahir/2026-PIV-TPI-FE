import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { Observable } from 'rxjs';

import {
  GenericButton,
  GenericCallout,
  GenericConfirmModal,
  GenericDisclosure,
  GenericEmptyState,
  GenericInput,
  GenericSelect,
  GenericSkeleton,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { LeaveConfirmable } from '../../../../../../core/guards/unsaved-changes.guard';
import { TPipe } from '../../../../../../core/i18n';
import { PermissionsService } from '../../../../../../core/services/permissions.service';
import { BackLinkComponent } from '../../../../../../shared/ui/back-link/back-link.component';
import { GoldenSetCaseInput } from '../../../../../course-calibration/data-access/calibration.models';
import { GoldenSetCaseEditor } from '../../../../../course-calibration/pages/golden-set-case-page/golden-set-case-editor';
import { InstitutionalGoldenSetsService } from '../../data-access/institutional-golden-sets.service';
import { GOLDEN_SET_CASES_PATH } from '../golden-set-cases-page/golden-set-cases-page.component';

export { NEW_CASE } from '../../../../../course-calibration/pages/golden-set-case-page/golden-set-case-editor';

/**
 * A case of the institutional golden set (`.../cases/:versionId/cases/:caseId`, `new` creates
 * one). The form is the course one (`GoldenSetCaseEditor`), without a course: the admin edits
 * while the version is a draft, and the case scores the five institutional dimensions.
 *
 * Leaving with changes that were not saved (the back link, the sidebar, the browser's Back or
 * closing the tab) asks first: the route has `unsavedChangesGuard` and the page `canLeave`.
 */
@Component({
  selector: 'app-golden-set-case-page',
  imports: [
    BackLinkComponent,
    GenericButton,
    GenericCallout,
    GenericConfirmModal,
    GenericDisclosure,
    GenericEmptyState,
    GenericInput,
    GenericSelect,
    GenericSkeleton,
    GenericTextarea,
    TPipe,
  ],
  templateUrl: './golden-set-case-page.component.html',
  styleUrl: './golden-set-case-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GoldenSetCasePageComponent extends GoldenSetCaseEditor implements LeaveConfirmable {
  private readonly service = inject(InstitutionalGoldenSetsService);
  private readonly permissions = inject(PermissionsService);

  readonly canManage = computed(() => this.permissions.can('manageInstitutionalGoldenSet'));

  readonly detail = this.service.detailResource(() => this.versionId());
  readonly editable = computed(() => this.canManage() && this.detail.value()?.state === 'DRAFT');
  readonly goldenSetHref = computed(
    () => `${GOLDEN_SET_CASES_PATH}/${encodeURIComponent(this.versionId())}`,
  );

  /** The "leave without saving?" question is open. */
  protected readonly confirmingLeave = signal(false);
  private leaveAnswer?: (leave: boolean) => void;

  constructor() {
    super();
    // Closing or reloading the tab with unsaved changes: the browser asks with its own text.
    effect(onCleanup => {
      if (!this.dirty() || typeof window === 'undefined') return;
      const handler = (event: BeforeUnloadEvent): void => {
        event.preventDefault();
        event.returnValue = '';
      };
      window.addEventListener('beforeunload', handler);
      onCleanup(() => window.removeEventListener('beforeunload', handler));
    });
  }

  /**
   * Asked by `unsavedChangesGuard` before any navigation leaves the page: with unsaved changes it
   * holds the navigation until the admin answers the question.
   */
  canLeave(): boolean | Promise<boolean> {
    if (!this.dirty() || this.saving()) {
      return true;
    }
    this.leaveAnswer?.(false);
    return new Promise<boolean>(resolve => {
      this.leaveAnswer = resolve;
      this.confirmingLeave.set(true);
    });
  }

  /** "Salir sin guardar": the held navigation goes on. */
  protected leave(): void {
    this.answerLeave(true);
  }

  /** "Seguir editando": the navigation is dropped and the form stays as it is. */
  protected stay(): void {
    this.answerLeave(false);
  }

  protected send(body: GoldenSetCaseInput): Observable<unknown> {
    const request = this.isNew()
      ? this.service.addCase(this.versionId(), body)
      : this.service.updateCase(this.versionId(), this.caseId(), body);
    return request;
  }

  private answerLeave(leave: boolean): void {
    this.confirmingLeave.set(false);
    this.leaveAnswer?.(leave);
    this.leaveAnswer = undefined;
  }
}
