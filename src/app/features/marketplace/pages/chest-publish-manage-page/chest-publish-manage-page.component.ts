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
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import { MARKETPLACE_HELP_TOPICS } from '../../help-topics';
import { ErrorStateComponent } from '../../../../core/ui/error-state/error-state.component';
import { CatalogManageService } from '../../data-access/catalog-manage.service';
import { CourseMarketContextService } from '../../data-access/course-market-context.service';
import { ChestCatalogOffer } from '../../data-access/chest-editor-prizes';
import { ChestEditorSession } from '../../data-access/chest-editor-session';
import { FormLeave } from '../../data-access/form-leave';
import { injectManageMarketLink } from '../../data-access/manage-market-link';
import { isMarketForbidden, marketErrorMessage } from '../../data-access/market-api-error';
import { CourseClosedNoticeComponent } from '../../ui/course-closed-notice';
import { ChestEditorComponent } from '../../ui/chest-editor/chest-editor.component';
import { ManageForbiddenStateComponent } from '../../ui/manage-forbidden-state';

/**
 * Container page for creating a new course chest with the step editor (US-12002, US-14145).
 */
@Component({
  selector: 'app-chest-publish-manage-page',
  standalone: true,
  imports: [
    HelpHintComponent,
    GenericCallout,
    GenericConfirmModal,
    GenericSkeleton,
    PageComponent,
    ErrorStateComponent,
    CourseClosedNoticeComponent,
    ManageForbiddenStateComponent,
    ChestEditorComponent,
    TPipe,
  ],
  templateUrl: './chest-publish-manage-page.component.html',
  styleUrl: './chest-publish-manage-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChestPublishManagePageComponent implements LeaveConfirmable {
  protected readonly helpTopics = MARKETPLACE_HELP_TOPICS;
  private readonly i18n = inject(I18nPort);
  private readonly catalogManage = inject(CatalogManageService);
  private readonly contextService = inject(CourseMarketContextService);
  private readonly router = inject(Router);
  protected readonly link = injectManageMarketLink();

  readonly courseId = input.required<string>();

  private readonly editor = viewChild(ChestEditorComponent);
  readonly leave = new FormLeave(() => this.editor()?.isDirty() ?? false);

  canLeave(targetUrl: string): boolean {
    return this.leave.canLeave(targetUrl);
  }

  // Course context & permissions
  readonly closed = this.contextService.courseClosed(() => this.courseId());
  readonly professorReadOnly = this.contextService.professorReadOnly(() => this.courseId());

  // Available catalog offers for prizes
  readonly offersResource = this.catalogManage.catalogResource(() => this.courseId());

  /** The course catalog as loaded; the step editor reads its prize rule and cards from it. */
  readonly catalogOffers = computed<readonly ChestCatalogOffer[]>(() =>
    // A resource in error state throws on `value()`.
    this.offersResource.error() ? [] : (this.offersResource.value() ?? []),
  );

  /** Where the prize picker sends the professor when no offer can be a prize. */
  readonly createOfferLink = computed(() => this.link(this.courseId(), 'publish'));

  /**
   * Saving, publishing and the status commands of the step editor (Taiga #14156). A draft saved
   * on the way to a failed publication stays in it, so the next try does not create another.
   */
  readonly session = new ChestEditorSession({
    courseId: (): string => this.courseId(),
    chest: (): null => null,
    done: (): void => this.leave.leaveAfterSave(this.link(this.courseId(), 'chests')),
  });

  readonly forbidden = computed(() => isMarketForbidden(this.offersResource.error()));

  /**
   * Why the course offers could not be loaded. Without them the prize picker would look like a
   * course with no offers, so the editor waits for a retry.
   */
  protected readonly offersErrorMessage = computed(() => {
    const error = this.offersResource.error();
    if (!error || isMarketForbidden(error)) return null;
    return marketErrorMessage(
      this.i18n,
      error,
      this.i18n.t('marketplace.manage.loadCatalogFallback'),
    );
  });

  goBack(): void {
    void this.router.navigate(this.link(this.courseId(), 'chests'));
  }
}
