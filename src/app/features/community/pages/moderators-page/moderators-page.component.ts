import {
  ChangeDetectionStrategy,
  Component,
  afterNextRender,
  DestroyRef,
  ElementRef,
  Injector,
  viewChild,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { Title } from '@angular/platform-browser';

import {
  GenericButtonStyle,
  GenericCallout,
  GenericSkeleton,
  GenericSubtitle,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import { ToastService } from '../../../../core/services/toast.service';
import { CohortModeratorsStore } from '../../data-access/cohort-moderators.store';
import type { AssignModeratorRequest } from '../../data-access/community.models';
import { CommunityStore } from '../../data-access/community.store';
import { COMMUNITY_HELP_TOPICS } from '../../help-topics';
import { ModeratorAssignDrawerComponent } from '../../ui/moderator-assign-drawer/moderator-assign-drawer.component';
import { ModeratorRevokeConfirmComponent } from '../../ui/moderator-revoke-confirm/moderator-revoke-confirm.component';
import { ModeratorsHistoryTableComponent } from '../../ui/moderators-history-table/moderators-history-table.component';
import { BreadcrumbService } from '../../../../core/layout/breadcrumb/breadcrumb.service';

/** Moderator the revoke confirmation is about. */
interface RevokeTarget {
  readonly studentUserId: string;
  readonly studentName: string | null;
}

/**
 * Moderators of a cohort: assign a student, revoke an assignment and read the history.
 *
 * Like the moderation tray, the permission lives in the page: a caller without
 * `canAssignModerators` is told so and the moderators endpoints are never called.
 * The drawer and the revoke dialog keep their own form state; this page only wires them
 * to the store and owns the toasts, which it dismisses when the screen goes away.
 */
@Component({
  selector: 'app-community-moderators-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    GenericButtonStyle,
    GenericCallout,
    GenericSkeleton,
    GenericSubtitle,
    GenericTitle,
    HelpHintComponent,
    ModeratorAssignDrawerComponent,
    ModeratorRevokeConfirmComponent,
    ModeratorsHistoryTableComponent,
    TPipe,
  ],
  providers: [CohortModeratorsStore],
  template: `
    <section class="moderators" [attr.aria-label]="'community.moderators.page.title' | t">
      <header class="moderators-head">
        <div class="moderators-title">
          <div class="title-row">
            <generic-title [level]="1">{{ 'community.moderators.page.title' | t }}</generic-title>
            <app-help-hint [topic]="help.moderators" />
          </div>
          <generic-subtitle>{{ 'community.moderators.page.subtitle' | t }}</generic-subtitle>
        </div>
        @if (allowed()) {
          <button
            genericButton
            data-assign
            #assignTrigger
            type="button"
            variant="primary"
            (click)="assignOpen.set(true)"
          >
            {{ 'community.moderators.page.assignButton' | t }}
          </button>
        }
      </header>

      @if (waiting()) {
        <div
          role="status"
          aria-busy="true"
          [attr.aria-label]="'community.moderators.page.loading' | t"
        >
          <generic-skeleton [lines]="6" />
        </div>
      } @else if (permissionsFailed()) {
        <generic-callout
          tone="danger"
          [title]="'community.moderators.page.permissionsError.title' | t"
          [live]="true"
        >
          <p class="message">{{ 'community.moderators.page.permissionsError.description' | t }}</p>
          <button genericButton type="button" variant="secondary" (click)="retryPermissions()">
            {{ 'community.moderators.page.retry' | t }}
          </button>
        </generic-callout>
      } @else if (!allowed()) {
        <generic-callout
          tone="danger"
          [title]="'community.moderators.page.denied.title' | t"
          [live]="true"
        >
          {{ 'community.moderators.page.denied.description' | t }}
        </generic-callout>
      } @else {
        <div class="moderators-content" [attr.aria-busy]="store.loading()">
          @if (store.loadError()) {
            <generic-callout
              tone="danger"
              [title]="'community.moderators.page.loadError.title' | t"
              [live]="true"
            >
              <p class="message">{{ 'community.moderators.page.loadError.description' | t }}</p>
              <button genericButton type="button" variant="secondary" (click)="store.load()">
                {{ 'community.moderators.page.retry' | t }}
              </button>
            </generic-callout>
          } @else {
            <app-community-moderators-history-table
              [rows]="store.rows()"
              [loading]="store.loading()"
              [canRevoke]="store.canAssign()"
              (revokeRequested)="requestRevoke($event)"
            />
          }
        </div>

        <app-community-moderator-assign-drawer
          [(open)]="assignOpen"
          [studentOptions]="store.studentOptions()"
          [saving]="store.saving()"
          [serverErrors]="store.fieldErrors()"
          [actionError]="store.actionError() ?? store.studentsError()"
          (studentSearch)="store.searchStudents($event)"
          (submitted)="assign($event)"
          (closed)="store.clearFieldErrors()"
          (edited)="store.clearFieldErrors()"
        />

        <app-community-moderator-revoke-confirm
          [(open)]="revokeOpen"
          [studentName]="revokeTarget()?.studentName ?? null"
          [saving]="store.saving()"
          [serverErrors]="store.fieldErrors()"
          [actionError]="store.actionError()"
          (confirmed)="revoke($event)"
          (cancelled)="revokeTarget.set(null)"
          (edited)="store.clearFieldErrors()"
        />
      }
    </section>
  `,
  styleUrl: './moderators-page.component.css',
})
export class ModeratorsPageComponent {
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nPort);
  private readonly document = inject(DOCUMENT);
  private readonly pageTitle = inject(Title);
  private readonly community = inject(CommunityStore);
  private readonly injector = inject(Injector);
  private readonly assignTrigger = viewChild<ElementRef<HTMLElement>>('assignTrigger');

  protected readonly help = COMMUNITY_HELP_TOPICS;

  /** Store of the screen; the page owns it, so leaving drops the state. */
  protected readonly store = inject(CohortModeratorsStore);

  protected readonly assignOpen = signal(false);
  protected readonly revokeOpen = signal(false);
  protected readonly revokeTarget = signal<RevokeTarget | null>(null);

  /** Toasts opened by this page, dismissed when it is left. */
  private readonly toastIds: string[] = [];

  /** The screen is waiting for the caller's permissions; a failure ends the wait. */
  protected readonly waiting = computed(
    () => this.community.isLoading() && !this.community.error(),
  );

  /** The caller's view of the cohort failed to load: not a denial, so it offers a retry. */
  protected readonly permissionsFailed = computed(
    () => !this.waiting() && !!this.community.error(),
  );

  protected readonly allowed = computed(
    () => !this.waiting() && !this.permissionsFailed() && this.store.canAssign(),
  );

  constructor() {
    effect(() => {
      this.i18n.lang();
      this.pageTitle.setTitle(
        `${this.i18n.t('community.moderators.page.title')} · ${this.i18n.t('community.title')}`,
      );
    });
    // Like the thread: the page owns its whole tail, Comunidad then Moderadores.
    inject(BreadcrumbService).bindPageCrumbs(() => [
      {
        label: this.i18n.t('community.title'),
        path: `/courses/${this.community.currentCohortId()}/community`,
      },
      { label: this.i18n.t('community.moderators.page.title') },
    ]);

    // Loads once the permission and the cohort are known; never without the permission.
    effect(() => {
      if (!this.allowed() || !this.community.currentCohortId()) return;
      untracked(() => this.store.load());
    });

    inject(DestroyRef).onDestroy(() => this.toastIds.forEach(id => this.toast.dismiss(id)));
  }

  protected retryPermissions(): void {
    this.document.location.reload();
  }

  protected async assign(request: AssignModeratorRequest): Promise<void> {
    if (!(await this.store.assign(request))) return;
    this.assignOpen.set(false);
    this.notify('community.moderators.page.toast.assigned');
  }

  protected requestRevoke(row: { studentUserId: string; studentName: string | null }): void {
    this.store.clearFieldErrors();
    this.revokeTarget.set({ studentUserId: row.studentUserId, studentName: row.studentName });
    this.revokeOpen.set(true);
  }

  protected async revoke(reason: string): Promise<void> {
    const target = this.revokeTarget();
    if (!target) return;
    if (!(await this.store.revoke(target.studentUserId, reason))) return;
    this.revokeOpen.set(false);
    // The row's ⋮ is gone after the refresh, so the dialog has nowhere to return the focus.
    afterNextRender(() => this.assignTrigger()?.nativeElement.focus(), {
      injector: this.injector,
    });
    this.notify('community.moderators.page.toast.revoked');
  }

  private notify(key: string): void {
    this.toastIds.push(this.toast.success(this.i18n.t(key)));
  }
}
