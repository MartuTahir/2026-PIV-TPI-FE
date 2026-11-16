import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import {
  GenericCard,
  GenericDataList,
  GenericPageHeader,
  GenericSkeleton,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { valueOr } from '../../../../core/http';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { roomDetailGroups } from '../../data-access/casino-room-display';
import { CasinoService } from '../../data-access/casino.service';
import { CasinoLoadErrorComponent } from '../../ui/casino-load-error/casino-load-error.component';
import { CasinoRoomBadgesComponent } from '../../ui/casino-room-badges/casino-room-badges.component';

/**
 * One room with every parameter of its configuration in plain language, grouped by what it governs
 * in its game. The staff reads it from the management route (any status), a student from the
 * published one.
 */
@Component({
  selector: 'app-casino-room-detail-page',
  imports: [
    CasinoLoadErrorComponent,
    CasinoRoomBadgesComponent,
    GenericCard,
    GenericDataList,
    GenericPageHeader,
    GenericSkeleton,
    GenericTitle,
    TPipe,
  ],
  template: `
    <section class="casino-page">
      @if (room(); as room) {
        <generic-page-header
          [title]="room.name"
          [backLink]="backLink()"
          [backLabel]="'casino.detail.back' | t"
        >
          <app-casino-room-badges meta [room]="room" />
        </generic-page-header>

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

  /** Route params. */
  readonly courseId = input.required<string>();
  readonly roomId = input.required<string>();

  private readonly roomResource = inject(CasinoService).room(
    () => this.courseId(),
    () => this.roomId(),
    () => this.permissions.can('manageCourseCatalog'),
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

  protected reload(): void {
    this.roomResource.reload();
  }
}
