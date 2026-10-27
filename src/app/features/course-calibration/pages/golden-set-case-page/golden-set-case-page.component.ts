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

import { TPipe } from '../../../../core/i18n';
import { CohortContextFacade } from '../../../courses/data-access/cohort-context.facade';
import { GoldenSetCaseInput } from '../../data-access/calibration.models';
import { CourseRubricPacksService } from '../../data-access/catalogs-api';
import { CourseGoldenSetsService, IdempotencyKeys } from '../../data-access/course-calibration-api';
import { GoldenSetCaseEditor } from './golden-set-case-editor';

export { NEW_CASE } from './golden-set-case-editor';

/**
 * A Golden Set case of the course (`.../golden-sets/:versionId/cases/:caseId`, `new` creates
 * one). The form lives in `GoldenSetCaseEditor`; this page reads the version of the active course,
 * lets edit only who can write in it, and sends a new case with an Idempotency-Key. A version
 * derived for a rubric pack names its dimensions with the pack's labels.
 */
@Component({
  selector: 'app-golden-set-case-page',
  imports: [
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
  private readonly facade = inject(CohortContextFacade);
  private readonly goldenSets = inject(CourseGoldenSetsService);
  private readonly packs = inject(CourseRubricPacksService);

  readonly courseId = computed(() => this.facade.cohort()?.id);
  readonly detail = this.goldenSets.detailResource(() => {
    const courseId = this.courseId();
    return courseId ? { courseId, versionId: this.versionId() } : undefined;
  });
  /** The pack the version was derived for; a failed read only leaves the keys as labels. */
  private readonly pack = this.packs.packResource(() => {
    const courseId = this.courseId();
    const packId = this.detail.value()?.prepared_for_rubric_version_id;
    return courseId && packId ? { courseId, versionId: packId } : undefined;
  });
  override readonly dimensionLabels = computed<Readonly<Record<string, string>>>(() =>
    Object.fromEntries((this.pack.value()?.dimensions ?? []).map(item => [item.key, item.label])),
  );
  readonly editable = computed(
    () => this.facade.canWrite() && this.detail.value()?.state === 'DRAFT',
  );
  readonly goldenSetHref = computed(
    () => `/courses/${this.courseId() ?? ''}/settings/calibration/golden-sets/${this.versionId()}`,
  );

  /** A new case keeps its Idempotency-Key while a retry of the same body may repeat it. */
  private readonly addKeys = new IdempotencyKeys();

  protected send(body: GoldenSetCaseInput): Observable<unknown> | null {
    const courseId = this.courseId();
    if (!courseId) {
      return null;
    }
    return this.isNew()
      ? this.addKeys.send(`${courseId}|${this.versionId()}|${JSON.stringify(body)}`, key =>
          this.goldenSets.addCase(courseId, this.versionId(), body, key),
        )
      : this.goldenSets.updateCase(courseId, this.versionId(), this.caseId(), body);
  }
}
