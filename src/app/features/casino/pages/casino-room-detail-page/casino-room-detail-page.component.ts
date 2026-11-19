import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { Observable } from 'rxjs';

import {
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericCard,
  GenericConfirmModal,
  GenericDataList,
  GenericPageHeader,
  GenericSkeleton,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { valueOr } from '../../../../core/http';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { BreadcrumbService } from '../../../../core/layout/breadcrumb/breadcrumb.service';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { ToastService } from '../../../../core/services/toast.service';
import { cohortDisplayName } from '../../../courses/data-access/cohort-settings.models';
import { CoursesService } from '../../../courses/data-access/courses.service';
import { casinoErrorText } from '../../data-access/casino-errors';
import { roomDetailGroups } from '../../data-access/casino-room-display';
import { CasinoService } from '../../data-access/casino.service';
import { CasinoLoadErrorComponent } from '../../ui/casino-load-error/casino-load-error.component';
import { CasinoRoomBadgesComponent } from '../../ui/casino-room-badges/casino-room-badges.component';

/**
 * One room with every parameter of its configuration in plain language, grouped by what it governs
 * in its game. The staff reads it from the management route (any status) and edits, publishes,
 * pauses or deletes it from here; a student reads the published one and sees no action.
 */
@Component({
  selector: 'app-casino-room-detail-page',
  imports: [
    CasinoLoadErrorComponent,
    CasinoRoomBadgesComponent,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericCard,
    GenericConfirmModal,
    GenericDataList,
    GenericPageHeader,
    GenericSkeleton,
    GenericTitle,
    RouterLink,
    TPipe,
  ],
  template: `
    <section class="casino-page">
      @if (room(); as room) {
        <generic-page-header [title]="room.name">
          <app-casino-room-badges meta [room]="room" />
          @if (staff() && room.status; as status) {
            <div actions class="actions">
              <a genericButton variant="secondary" size="sm" [routerLink]="editLink()">
                {{ 'casino.actions.edit' | t }}
              </a>
              @if (status === 'PUBLISHED') {
                <generic-button
                  variant="secondary"
                  size="sm"
                  [disabled]="!!busy()"
                  (click)="pause()"
                >
                  {{ (busy() === 'pause' ? 'casino.actions.working' : 'casino.actions.pause') | t }}
                </generic-button>
              } @else {
                <!-- Only a draft or a paused room can be published or deleted. -->
                <generic-button
                  variant="primary"
                  size="sm"
                  [disabled]="!!busy()"
                  (click)="publish()"
                >
                  {{
                    (busy() === 'publish' ? 'casino.actions.working' : 'casino.actions.publish') | t
                  }}
                </generic-button>
                <generic-button
                  variant="danger"
                  size="sm"
                  [disabled]="!!busy()"
                  (click)="confirmingDelete.set(true)"
                >
                  {{ 'casino.actions.delete' | t }}
                </generic-button>
              }
            </div>
          }
        </generic-page-header>

        @if (actionError(); as message) {
          <generic-callout tone="danger" [live]="true">{{ message }}</generic-callout>
        }

        <generic-confirm-modal
          destructive
          [(open)]="confirmingDelete"
          [title]="'casino.actions.deleteTitle' | t: { name: room.name }"
          [message]="'casino.actions.deleteMessage' | t"
          [confirmLabel]="'casino.actions.deleteConfirm' | t"
          [cancelLabel]="'casino.actions.cancel' | t"
          (confirmed)="remove()"
        />

        <div class="grid">
          @for (group of groups(); track group.title) {
            <generic-card [fill]="true">
              <section class="panel" [attr.aria-label]="group.title">
                <generic-title [level]="2">{{ group.title }}</generic-title>
                <generic-data-list [items]="group.facts" />
              </section>
            </generic-card>
          }
        </div>
      } @else {
        <generic-page-header
          [title]="'casino.title' | t"
          [backLink]="backLink()"
          [backLabel]="'casino.detail.back' | t"
        />
        @if (error(); as failure) {
          <app-casino-load-error
            [error]="failure"
            [backLink]="backLink()"
            [backLabel]="'casino.detail.back' | t"
            (retry)="reload()"
          />
        } @else {
          <div class="grid" role="status" [attr.aria-label]="'casino.detail.loading' | t">
            @for (placeholder of [0, 1, 2]; track placeholder) {
              <generic-skeleton variant="card" aria-hidden="true" />
            }
          </div>
        }
      }
    </section>
  `,
  styleUrl: '../casino-pages.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CasinoRoomDetailPageComponent {
  private readonly i18n = inject(I18nPort);
  private readonly permissions = inject(PermissionsService);
  private readonly casino = inject(CasinoService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  /** Route params. */
  readonly courseId = input.required<string>();
  readonly roomId = input.required<string>();

  /** The same capability that picks the teacher view of the rooms list. */
  protected readonly staff = computed(() => this.permissions.can('manageCourseCatalog'));

  private readonly roomResource = this.casino.room(
    () => this.courseId(),
    () => this.roomId(),
    () => this.staff(),
  );

  /** The staff action in flight: the others wait for it. */
  protected readonly busy = signal<'publish' | 'pause' | 'delete' | null>(null);
  protected readonly actionError = signal('');
  protected readonly confirmingDelete = signal(false);
  protected readonly editLink = computed(
    () => `${this.backLink()}/rooms/${encodeURIComponent(this.roomId())}/edit`,
  );

  protected readonly room = computed(() => valueOr(this.roomResource, undefined));
  protected readonly error = computed(() => this.roomResource.error());
  protected readonly groups = computed(() => {
    this.i18n.lang();
    const room = this.room();
    return room ? roomDetailGroups(room, this.i18n) : [];
  });
  protected readonly backLink = computed(
    () => `/game-rooms/${encodeURIComponent(this.courseId())}`,
  );
  private readonly cohorts = inject(CoursesService).getMyActiveCohortsResource(() => true);

  constructor() {
    inject(BreadcrumbService).bindPageCrumbs(() => {
      const cohort = this.cohorts.value()?.content.find(item => item.id === this.courseId());
      const roomName = this.room()?.name;
      return [
        ...(cohort ? [{ label: cohortDisplayName(cohort), path: this.backLink() }] : []),
        ...(roomName ? [{ label: roomName }] : []),
      ];
    });
  }

  protected reload(): void {
    this.roomResource.reload();
  }

  protected publish(): void {
    this.run(
      'publish',
      this.casino.publishRoom(this.courseId(), Number(this.roomId())),
      'published',
    );
  }

  protected pause(): void {
    this.run('pause', this.casino.pauseRoom(this.courseId(), Number(this.roomId())), 'paused');
  }

  protected remove(): void {
    this.run('delete', this.casino.deleteRoom(this.courseId(), Number(this.roomId())), 'deleted');
  }

  /** Runs one staff action: its result is told by a toast, its failure next to the buttons. */
  private run(
    action: 'publish' | 'pause' | 'delete',
    request: Observable<unknown>,
    doneKey: string,
  ): void {
    if (this.busy()) return;
    this.busy.set(action);
    this.actionError.set('');
    request.subscribe({
      next: () => {
        this.busy.set(null);
        this.toast.success(this.i18n.t(`casino.actions.${doneKey}`));
        // A deleted room has no detail any more: back to the list.
        if (action === 'delete') void this.router.navigateByUrl(this.backLink());
        else this.roomResource.reload();
      },
      error: (failure: unknown) => {
        this.busy.set(null);
        this.actionError.set(casinoErrorText(this.i18n, failure));
      },
    });
  }
}
