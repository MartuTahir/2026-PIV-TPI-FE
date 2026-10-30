import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Observable } from 'rxjs';

import {
  GenericButton,
  GenericCallout,
  GenericDisclosure,
  GenericEmptyState,
  GenericInput,
  GenericSelect,
  GenericSkeleton,
  GenericTextarea,
} from '@2026-p4-fe/ui';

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
 */
@Component({
  selector: 'app-golden-set-case-page',
  imports: [
    BackLinkComponent,
    GenericButton,
    GenericCallout,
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
export class GoldenSetCasePageComponent extends GoldenSetCaseEditor {
  private readonly service = inject(InstitutionalGoldenSetsService);
  private readonly permissions = inject(PermissionsService);

  readonly canManage = computed(() => this.permissions.can('manageInstitutionalGoldenSet'));

  readonly detail = this.service.detailResource(() => this.versionId());
  readonly editable = computed(() => this.canManage() && this.detail.value()?.state === 'DRAFT');
  readonly goldenSetHref = computed(
    () => `${GOLDEN_SET_CASES_PATH}/${encodeURIComponent(this.versionId())}`,
  );

  protected send(body: GoldenSetCaseInput): Observable<unknown> {
    return this.isNew()
      ? this.service.addCase(this.versionId(), body)
      : this.service.updateCase(this.versionId(), this.caseId(), body);
  }
}
