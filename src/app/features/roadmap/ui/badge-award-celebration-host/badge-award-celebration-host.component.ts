import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { ThemeService as UiThemeService } from '@2026-p4-fe/ui';

import { AccentService } from '../../../../core/accent/accent.service';
import { VisionService } from '../../../../core/a11y/vision.service';
import { AuthService } from '../../../../core/auth/auth.service';
import { RegionalFormatService } from '../../../../core/format';
import { I18nPort } from '../../../../core/i18n';
import {
  organizationPathPrefix,
  scopeOrganizationPath,
} from '../../../../core/organization/organization-route.util';
import { NotificationsService } from '../../../notifications/data-access/services/notifications.service';
import { badgeAwardNotificationOf } from '../../data-access/badges/badge-award-notification';
import { readSeen, seenKey, writeSeen } from '../../data-access/badges/badge-celebration';
import { badgeShowcaseItem } from '../../data-access/badges/badge-showcase';
import { BadgesDataPort } from '../../data-access/badges/badges-data.port';
import type { StudentBadge } from '../../data-access/badges/badges.models';
import { HttpBadgesAdapter } from '../../data-access/badges-http/http-badges.adapter';
import { ThemeService as RoadmapThemeService } from '../../data-access/theme/theme.service';
import { insignia3dImageOf } from '../badge-icons/insignia-3d';
import { BadgeCelebrationComponent } from '../badge-celebration/badge-celebration.component';

/** Shows a badge celebration immediately after the notification SSE reports an award. */
@Component({
  selector: 'app-badge-award-celebration-host',
  imports: [BadgeCelebrationComponent],
  providers: [{ provide: BadgesDataPort, useClass: HttpBadgesAdapter }],
  template: `
    <app-badge-celebration
      [open]="open()"
      (openChange)="onOpenChange($event)"
      [badges]="items()"
      (viewBadges)="viewBadges()"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BadgeAwardCelebrationHostComponent {
  private readonly notifications = inject(NotificationsService);
  private readonly badgesData = inject(BadgesDataPort);
  private readonly auth = inject(AuthService);
  private readonly i18n = inject(I18nPort);
  private readonly regional = inject(RegionalFormatService);
  private readonly uiTheme = inject(UiThemeService);
  private readonly accent = inject(AccentService);
  private readonly vision = inject(VisionService);
  private readonly roadmapTheme = inject(RoadmapThemeService);
  private readonly router = inject(Router);
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly handledNotifications = new Set<string>();
  private readonly courseId = signal<string | null>(null);
  private readonly celebrated = signal<StudentBadge[]>([]);

  protected readonly open = signal(false);
  protected readonly items = computed(() => {
    this.i18n.lang();
    const themeKey = [
      this.uiTheme.theme(),
      this.accent.active(),
      this.vision.mode(),
      this.roadmapTheme.environment(),
    ].join('|');
    return this.celebrated().map(badge =>
      badgeShowcaseItem(
        this.i18n,
        this.regional,
        { ...badge, node: undefined },
        true,
        insignia3dImageOf(badge.code, themeKey, badge.iconTier),
      ),
    );
  });

  constructor() {
    effect(() => {
      const notification = this.notifications.latestReceivedNotification();
      if (notification) untracked(() => this.loadAward(notification));
    });
  }

  private loadAward(notification: Parameters<typeof badgeAwardNotificationOf>[0]): void {
    if (this.handledNotifications.has(notification.id)) return;
    this.handledNotifications.add(notification.id);
    const award = badgeAwardNotificationOf(notification);
    const studentId = this.auth.currentUser()?.id;
    if (!award || !studentId || this.wasSeen(award.courseId, studentId, award.badgeId)) return;

    this.badgesData
      .getStudentBadges(award.courseId, studentId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(result => {
        const badge = result.earned.find(item => item.badgeId === award.badgeId);
        if (!badge) return;
        this.remember(award.courseId, studentId, badge.badgeId);
        this.courseId.set(award.courseId);
        this.celebrated.update(current =>
          current.some(item => item.badgeId === badge.badgeId) ? current : [...current, badge],
        );
        this.open.set(true);
      });
  }

  private storage(): Storage | undefined {
    try {
      return this.document.defaultView?.localStorage;
    } catch {
      return undefined;
    }
  }

  private wasSeen(courseId: string, studentId: string, badgeId: string): boolean {
    const storage = this.storage();
    if (!storage) return false;
    return readSeen(storage, seenKey(courseId, studentId))?.has(badgeId) ?? false;
  }

  private remember(courseId: string, studentId: string, badgeId: string): void {
    const storage = this.storage();
    if (!storage) return;
    const key = seenKey(courseId, studentId);
    const seen = readSeen(storage, key) ?? new Set<string>();
    writeSeen(storage, key, [...seen, badgeId]);
  }

  protected onOpenChange(open: boolean): void {
    this.open.set(open);
    if (!open) this.celebrated.set([]);
  }

  protected viewBadges(): void {
    const courseId = this.courseId();
    if (!courseId) return;
    this.onOpenChange(false);
    const path = scopeOrganizationPath(
      organizationPathPrefix(this.router.url),
      `/roadmap/badges/${courseId}`,
    );
    void this.router.navigateByUrl(path);
  }
}
