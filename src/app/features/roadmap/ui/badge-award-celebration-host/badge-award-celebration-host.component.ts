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
import { NavigationEnd, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import {
  EMPTY,
  Subscription,
  catchError,
  exhaustMap,
  filter,
  forkJoin,
  map,
  of,
  take,
  timer,
} from 'rxjs';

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
import { BadgeAwardAnnouncer } from '../../data-access/badges/badge-award-announcer';
import { BadgeSpotlight } from '../../data-access/badges/badge-spotlight';
import { readSeen, seenKey, writeSeen } from '../../data-access/badges/badge-celebration';
import { badgeShowcaseItem } from '../../data-access/badges/badge-showcase';
import type { BadgeNodeRef } from '../../data-access/badges/badge-text';
import { BadgesDataPort } from '../../data-access/badges/badges-data.port';
import type { StudentBadge } from '../../data-access/badges/badges.models';
import { HttpBadgesAdapter } from '../../data-access/badges-http/http-badges.adapter';
import { HttpRoadmapAdapter } from '../../data-access/roadmap-http/http-roadmap.adapter';
import { RoadmapDataPort } from '../../data-access/roadmap/roadmap-data.port';
import { withSubsections, type Section } from '../../data-access/roadmap/roadmap.models';
import { SyncChannelService } from '../../data-access/roadmap/sync-channel.service';
import { ThemeService as RoadmapThemeService } from '../../data-access/theme/theme.service';
import { insignia3dImageOf } from '../badge-icons/insignia-3d';
import { BadgeCelebrationComponent } from '../badge-celebration/badge-celebration.component';

/** How often, and how many times, a finished challenge is checked for a new badge. */
const WATCH_INTERVAL_MS = 3000;
const WATCH_ATTEMPTS = 10;

/** Every node of the course by its id, with the unit it belongs to. */
function nodeRefsOf(sections: readonly Section[]): Map<string, BadgeNodeRef> {
  return new Map(
    withSubsections(sections).flatMap(unit =>
      unit.activities.map(node => [node.id, { name: node.name, unit: unit.name }] as const),
    ),
  );
}

/**
 * Which look the celebration takes: the game-style one in the 3D roadmap, the plain one in the
 * simplified views. Other screens (a challenge attempt, the dashboard...) say nothing and keep
 * the look of the last view the student was in.
 */
function viewOf(url: string): 'neon' | 'simple' | null {
  const path = url.split(/[?#]/)[0];
  if (/\/roadmap\/(student\/)?play(\/|$)/.test(path)) return 'neon';
  if (/\/(courses|dashboard)(\/|$)|\/roadmap\/badges(\/|$)/.test(path)) return 'simple';
  return null;
}

/** Shows the badge celebration as soon as a content read or a finished challenge grants one. */
@Component({
  selector: 'app-badge-award-celebration-host',
  imports: [BadgeCelebrationComponent],
  providers: [
    { provide: BadgesDataPort, useClass: HttpBadgesAdapter },
    { provide: RoadmapDataPort, useClass: HttpRoadmapAdapter },
  ],
  template: `
    <app-badge-celebration
      [open]="open()"
      [variant]="view()"
      (openChange)="onOpenChange($event)"
      [badges]="items()"
      (viewBadges)="viewBadges()"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BadgeAwardCelebrationHostComponent {
  private readonly announcer = inject(BadgeAwardAnnouncer);
  private readonly spotlight = inject(BadgeSpotlight);
  private readonly syncChannel = inject(SyncChannelService);
  private readonly badgesData = inject(BadgesDataPort);
  private readonly roadmapData = inject(RoadmapDataPort);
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
  private challengeWatch: Subscription | undefined;
  /** The last 3D roadmap screen the student was in, to take them back there. */
  private worldUrl: string | null = viewOf(this.router.url) === 'neon' ? this.router.url : null;
  private readonly courseId = signal<string | null>(null);
  private readonly celebrated = signal<StudentBadge[]>([]);
  private readonly nodes = signal<ReadonlyMap<string, BadgeNodeRef>>(new Map());

  protected readonly open = signal(false);
  protected readonly view = signal<'neon' | 'simple'>(viewOf(this.router.url) ?? 'simple');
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
        { ...badge, node: badge.nodeId ? this.nodes().get(badge.nodeId) : undefined },
        true,
        insignia3dImageOf(badge.code, themeKey, badge.iconTier),
        false,
      ),
    );
  });

  constructor() {
    effect(() => {
      const award = this.announcer.latest();
      if (award) untracked(() => this.celebrate(award.courseId, award.badgeIds));
    });
    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(event => {
        const next = viewOf(event.urlAfterRedirects);
        if (next) this.view.set(next);
        if (next === 'neon') this.worldUrl = event.urlAfterRedirects;
      });
    // A finished challenge reaches the roadmap through Kafka, so its badges are not in the
    // submit response: look for them for a few seconds in the course the student is playing.
    this.syncChannel.events$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(message => {
      if (message.type === 'roadmap_updated') this.watchChallengeBadges();
    });
  }

  private celebrate(courseId: string, badgeIds: readonly string[]): void {
    const studentId = this.auth.currentUser()?.id;
    if (!studentId) return;
    // The node name comes from the course roadmap, which this screen outside the roadmap lacks.
    forkJoin({
      result: this.badgesData.getStudentBadges(courseId, studentId),
      nodes: this.roadmapData.getRoadmap(courseId, undefined, { quiet: true }).pipe(
        map(roadmap => nodeRefsOf(roadmap.sections)),
        catchError(() => of(new Map<string, BadgeNodeRef>())),
      ),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(({ result, nodes }) => {
        this.nodes.set(nodes);
        const fresh = result.earned.filter(
          badge =>
            badgeIds.includes(badge.badgeId) && !this.wasSeen(courseId, studentId, badge.badgeId),
        );
        if (!fresh.length) return;
        fresh.forEach(badge => this.remember(courseId, studentId, badge.badgeId));
        this.courseId.set(courseId);
        this.celebrated.update(current => [
          ...current,
          ...fresh.filter(badge => !current.some(item => item.badgeId === badge.badgeId)),
        ]);
        this.open.set(true);
      });
  }

  private watchChallengeBadges(): void {
    const courseId = this.announcer.activeCourseId();
    const studentId = this.auth.currentUser()?.id;
    if (!courseId || !studentId) return;
    this.challengeWatch?.unsubscribe();
    // What the student already knows: the remembered badges or, the first time, the first reading.
    let known = readSeen(this.storage(), seenKey(courseId, studentId));
    this.challengeWatch = timer(0, WATCH_INTERVAL_MS)
      .pipe(
        take(WATCH_ATTEMPTS),
        exhaustMap(() =>
          this.badgesData.getStudentBadges(courseId, studentId).pipe(catchError(() => EMPTY)),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(result => {
        const ids = result.earned.map(badge => badge.badgeId);
        if (!known) {
          known = new Set(ids);
          return;
        }
        const fresh = ids.filter(id => !known?.has(id));
        if (!fresh.length) return;
        this.challengeWatch?.unsubscribe();
        this.announcer.announce(courseId, fresh);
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
    // «Mis insignias» points these out: it scrolls to them and flies each one to its card.
    this.spotlight.show(
      courseId,
      this.celebrated().map(badge => badge.badgeId),
    );
    this.onOpenChange(false);
    const path = scopeOrganizationPath(
      organizationPathPrefix(this.router.url),
      `/roadmap/badges/${courseId}`,
    );
    // From the 3D roadmap the way back in «Mis insignias» leads to the 3D roadmap, not the course.
    const url = this.view() === 'neon' && this.worldUrl ? this.worldUrl : null;
    void this.router.navigateByUrl(url ? `${path}?returnUrl=${encodeURIComponent(url)}` : path);
  }
}
