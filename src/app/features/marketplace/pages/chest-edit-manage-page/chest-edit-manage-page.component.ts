import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';

import { GenericCallout, GenericConfirmModal, GenericSkeleton } from '@2026-p4-fe/ui';

import { LeaveConfirmable } from '../../../../core/guards/unsaved-changes.guard';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { PageComponent } from '../../../../core/layout/page/page.component';
import { ErrorStateComponent } from '../../../../core/ui/error-state/error-state.component';
import { CatalogManageService } from '../../data-access/catalog-manage.service';
import { CourseMarketContextService } from '../../data-access/course-market-context.service';
import { ChestManageService } from '../../data-access/chest-manage.service';
import { ChestCatalogOffer } from '../../data-access/chest-editor-prizes';
import { ChestEditorSession } from '../../data-access/chest-editor-session';
import { ChestResponse } from '../../data-access/chest.models';
import { FormLeave } from '../../data-access/form-leave';
import { injectManageMarketLink } from '../../data-access/manage-market-link';
import { chestErrorMessage, isMarketForbidden } from '../../data-access/market-api-error';
import { CourseClosedNoticeComponent } from '../../ui/course-closed-notice';
import { ChestEditorComponent } from '../../ui/chest-editor/chest-editor.component';
import { ManageForbiddenStateComponent } from '../../ui/manage-forbidden-state';

/**
 * Container page for editing an existing course chest with the step editor (US-12002,
 * US-14145).
 */
@Component({
  selector: 'app-chest-edit-manage-page',
  standalone: true,
  imports: [
    GenericCallout,
    GenericConfirmModal,
    GenericSkeleton,
    ErrorStateComponent,
    PageComponent,
    CourseClosedNoticeComponent,
    ManageForbiddenStateComponent,
    ChestEditorComponent,
    TPipe,
  ],
  templateUrl: './chest-edit-manage-page.component.html',
  styleUrl: './chest-edit-manage-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChestEditManagePageComponent implements LeaveConfirmable {
  private readonly i18n = inject(I18nPort);
  private readonly chestService = inject(ChestManageService);
  private readonly catalogManage = inject(CatalogManageService);
  private readonly contextService = inject(CourseMarketContextService);
  private readonly router = inject(Router);
  protected readonly link = injectManageMarketLink();

  readonly courseId = input.required<string>();
  readonly chestId = input.required<string>();

  private readonly editor = viewChild(ChestEditorComponent);
  readonly leave = new FormLeave(() => this.editor()?.isDirty() ?? false);

  canLeave(targetUrl: string): boolean {
    return this.leave.canLeave(targetUrl);
  }

  // Course context & permissions
  readonly closed = this.contextService.courseClosed(() => this.courseId());
  readonly professorReadOnly = this.contextService.professorReadOnly(() => this.courseId());

  // Chest resource
  readonly chestResource = this.chestService.chest(
    () => this.courseId(),
    () => this.chestId(),
  );

  // Catalog offers
  readonly offersResource = this.catalogManage.catalogResource(() => this.courseId());

  /** The course catalog as loaded; the step editor reads its prize rule and cards from it. */
  readonly catalogOffers = computed<readonly ChestCatalogOffer[]>(() =>
    // A resource in error state throws on `value()`.
    this.offersResource.error() ? [] : (this.offersResource.value() ?? []),
  );

  /** Where the prize picker sends the professor when no offer can be a prize. */
  readonly createOfferLink = computed(() => this.link(this.courseId(), 'publish'));

  /** Saving, publishing and the status commands of the step editor (Taiga #14156). */
  readonly session = new ChestEditorSession({
    courseId: (): string => this.courseId(),
    // A resource in error state throws on `value()`.
    chest: (): ChestResponse | undefined =>
      this.chestResource.error() ? undefined : this.chestResource.value(),
    done: (): void => this.leave.leaveAfterSave(this.link(this.courseId(), 'chests')),
  });

  readonly forbidden = computed(
    () =>
      isMarketForbidden(this.chestResource.error()) ||
      isMarketForbidden(this.offersResource.error()),
  );

  protected readonly loadErrorMessage = computed(() => {
    const error = this.chestResource.error() ?? this.offersResource.error();
    return error
      ? chestErrorMessage(
          this.i18n,
          error,
          this.i18n.t('marketplace.chests.manage.loadFailedTitle'),
        )
      : null;
  });

  reloadAll(): void {
    this.chestResource.reload();
    this.offersResource.reload();
  }

  goBack(): void {
    void this.router.navigate(this.link(this.courseId(), 'chests', this.chestId()));
  }
}
