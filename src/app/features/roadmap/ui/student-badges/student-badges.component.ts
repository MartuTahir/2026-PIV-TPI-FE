import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { rxResource } from '@angular/core/rxjs-interop';
import {
  type GenericAchievementBadge,
  type InsigniaKind,
  GenericBadgeShowcase,
  GenericButton,
  GenericButtonStyle,
  GenericEmptyState,
  GenericInsigniaIcon,
  GenericModal,
  GenericTable,
  GenericTableCell,
  type GenericTableColumn,
  type GenericTableRow,
  GenericViewToggle,
  type ViewMode,
  GenericSpinner,
  GenericSubtitle,
  ThemeService as UiThemeService,
} from '@2026-p4-fe/ui';

import { AccentService } from '../../../../core/accent/accent.service';
import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { VisionService } from '../../../../core/a11y/vision.service';
import { AuthService } from '../../../../core/auth/auth.service';
import { RegionalFormatService } from '../../../../core/format';
import {
  persistViewMode,
  readPersistedViewMode,
} from '../../../../core/utils/persisted-view-mode.util';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { BadgesDataPort } from '../../data-access/badges/badges-data.port';
import {
  newlyEarned,
  readSeen,
  seenKey,
  writeSeen,
} from '../../data-access/badges/badge-celebration';
import { badgeDate, badgeReason, badgeShowcaseItem } from '../../data-access/badges/badge-showcase';
import {
  type BadgeNodeRef,
  badgeDescription,
  badgeName,
} from '../../data-access/badges/badge-text';
import type { StudentBadge } from '../../data-access/badges/badges.models';
import { ThemeService as RoadmapThemeService } from '../../data-access/theme/theme.service';
import { insignia3dImageOf } from '../badge-icons/insignia-3d';
import { insigniaArtOf, insigniaColorOf } from '../badge-icons/insignia-art';

/** Where the student's choice of cards or list is remembered. */
const VIEW_KEY = 'tpi.view.roadmap.mybadges';

/**
 * «Mis insignias» of a course for the student: the earned ones, saying why each was earned and
 * when, and the pending ones, saying what earns them. Same data as their row of the ranking, in a
 * place of its own reached from the course content.
 */
@Component({
  selector: 'app-student-badges',
  imports: [
    GenericBadgeShowcase,
    GenericButton,
    GenericButtonStyle,
    GenericEmptyState,
    GenericInsigniaIcon,
    GenericModal,
    GenericTable,
    GenericTableCell,
    GenericViewToggle,
    GenericSpinner,
    GenericSubtitle,
    OverlayFocusDirective,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './student-badges.component.html',
  styleUrl: './student-badges.component.css',
})
export class StudentBadgesComponent {
  /** Course-cohort whose badges are shown. */
  readonly courseCohortId = input.required<string>();
  /** Each node of the course by its id, so a badge of a node says which node and unit earn it. */
  readonly nodes = input<ReadonlyMap<string, BadgeNodeRef>>(new Map());

  private readonly data = inject(BadgesDataPort);
  private readonly auth = inject(AuthService);
  private readonly i18n = inject(I18nPort);
  private readonly regional = inject(RegionalFormatService);
  private readonly uiTheme = inject(UiThemeService);
  private readonly accent = inject(AccentService);
  private readonly vision = inject(VisionService);
  private readonly roadmapTheme = inject(RoadmapThemeService);

  private insigniaThemeKey(): string {
    return [
      this.uiTheme.theme(),
      this.accent.active(),
      this.vision.mode(),
      this.roadmapTheme.environment(),
    ].join('|');
  }

  /** The badge with its node, when the roadmap of the course has it. */
  private withNode(badge: StudentBadge): StudentBadge & { node?: BadgeNodeRef } {
    return { ...badge, node: badge.nodeId ? this.nodes().get(badge.nodeId) : undefined };
  }

  /** The signed-in student's badges of the course (never another student's). */
  protected readonly badges = rxResource({
    params: () => {
      const courseId = this.courseCohortId();
      const studentId = this.auth.currentUser()?.id;
      return courseId && studentId ? { courseId, studentId } : undefined;
    },
    stream: ({ params }) => this.data.getStudentBadges(params.courseId, params.studentId),
  });

  protected readonly earned = computed(() => {
    this.i18n.lang(); // re-translate when the language changes
    const themeKey = this.insigniaThemeKey();
    return (this.badges.value()?.earned ?? []).map(b =>
      badgeShowcaseItem(
        this.i18n,
        this.regional,
        this.withNode(b),
        true,
        insignia3dImageOf(b.code, themeKey, b.iconTier),
      ),
    );
  });

  // ── cards or list, as in the teacher's catalog
  protected readonly view = signal<ViewMode>(readPersistedViewMode(VIEW_KEY, 'cards'));

  protected onViewChange(mode: ViewMode): void {
    this.view.set(mode);
    persistViewMode(VIEW_KEY, mode);
  }

  /** Columns of the list of earned badges; a pending one has no date yet. */
  protected readonly earnedColumns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    return [
      { key: 'name', header: this.i18n.t('badges.mine.col.name') },
      { key: 'how', header: this.i18n.t('badges.mine.col.how'), priority: 'secondary' },
      { key: 'date', header: this.i18n.t('badges.mine.col.date'), priority: 'secondary' },
    ];
  });

  protected readonly pendingColumns = computed<GenericTableColumn[]>(() =>
    this.earnedColumns().slice(0, 2),
  );

  protected readonly earnedRows = computed<GenericTableRow[]>(() => {
    this.i18n.lang();
    return (this.badges.hasValue() ? this.badges.value().earned : []).map(b => ({
      badgeId: b.badgeId,
      name: badgeName(this.i18n, b),
      how: badgeReason(this.i18n, this.withNode(b)),
      date: badgeDate(this.regional, b.grantedIn),
    }));
  });

  protected readonly pendingRows = computed<GenericTableRow[]>(() => {
    this.i18n.lang();
    return (this.badges.hasValue() ? this.badges.value().pending : []).map(b => ({
      badgeId: b.badgeId,
      name: badgeName(this.i18n, b),
      how: badgeReason(this.i18n, this.withNode(b)),
    }));
  });

  private readonly badgeById = computed(() => {
    const value = this.badges.hasValue() ? this.badges.value() : undefined;
    return new Map([...(value?.earned ?? []), ...(value?.pending ?? [])].map(b => [b.badgeId, b]));
  });

  /** Badge behind a table row; the cell template needs the whole badge, the row only has text. */
  protected badgeOf(row: GenericTableRow): StudentBadge | undefined {
    return this.badgeById().get(String(row['badgeId']));
  }

  protected rowImage(b: StudentBadge): string | undefined {
    return insignia3dImageOf(b.code, this.insigniaThemeKey(), b.iconTier);
  }

  protected rowArt(b: StudentBadge): InsigniaKind {
    return insigniaArtOf(b.code);
  }

  protected rowColor(b: StudentBadge): string {
    return insigniaColorOf(b.code, b.iconTier) ?? 'var(--accent-primary)';
  }

  // ── detail of a badge, opened by clicking its card
  /** Id of the badge whose detail is open. */
  protected readonly detailId = signal<string | null>(null);
  protected readonly detailOpen = signal(false);

  /** The badge of the open detail: big medallion, state, how it is earned and when. */
  protected readonly detail = computed(() => {
    this.i18n.lang();
    const id = this.detailId();
    const value = this.badges.hasValue() ? this.badges.value() : undefined;
    const earnedBadge = value?.earned.find(b => b.badgeId === id);
    const badge = earnedBadge ?? value?.pending.find(b => b.badgeId === id);
    if (!badge) return null;
    const named = this.withNode(badge);
    const how = badgeReason(this.i18n, named);
    const about = badgeDescription(this.i18n, named).trim();
    const date = earnedBadge ? badgeDate(this.regional, badge.grantedIn) : '';
    return {
      name: badgeName(this.i18n, badge),
      earned: earnedBadge !== undefined,
      imageUrl: insignia3dImageOf(badge.code, this.insigniaThemeKey(), badge.iconTier),
      art: insigniaArtOf(badge.code),
      color: insigniaColorOf(badge.code, badge.iconTier) ?? 'var(--accent-primary)',
      how,
      // The free text of the teacher, when it says more than the rule already does.
      about: about && about !== how ? about : '',
      date: date ? this.i18n.t('badges.mine.earnedOn', { date }) : '',
    };
  });

  protected openDetail(item: GenericAchievementBadge): void {
    this.showDetail(item.id);
  }

  protected showDetail(id: string): void {
    this.detailId.set(id);
    this.detailOpen.set(true);
  }

  // ── celebration of a badge just earned
  private readonly document = inject(DOCUMENT);
  private readonly earnedSection = viewChild<ElementRef<HTMLElement>>('earnedSection');

  /** The badges earned since the student last looked, shown in the celebration. */
  protected readonly celebrated = signal<StudentBadge[]>([]);
  protected readonly celebrationOpen = signal(false);
  /** Pieces of confetti; drawn only with CSS and hidden for who asked for less motion. */
  protected readonly confetti = Array.from({ length: 18 }, (_, i) => i);

  protected readonly celebratedItems = computed(() => {
    this.i18n.lang();
    const themeKey = this.insigniaThemeKey();
    return this.celebrated().map(b =>
      badgeShowcaseItem(
        this.i18n,
        this.regional,
        this.withNode(b),
        true,
        insignia3dImageOf(b.code, themeKey, b.iconTier),
      ),
    );
  });

  protected readonly celebrationTitle = computed(() => {
    this.i18n.lang();
    const n = this.celebrated().length;
    return n === 1
      ? this.i18n.t('badges.celebration.titleOne')
      : this.i18n.t('badges.celebration.titleMany', { n });
  });

  constructor() {
    effect(() => {
      // `value()` throws while the resource is in error: only read it when there is one.
      const earned = this.badges.hasValue() ? this.badges.value().earned : undefined;
      if (earned) untracked(() => this.celebrateNew(earned));
    });
  }

  /**
   * Celebrates the badges earned since the student last looked. The first time nothing is
   * celebrated (they would all be «new»); what was seen is remembered right away so reloading the
   * page does not celebrate it again. Without a usable storage nothing is celebrated at all.
   */
  private celebrateNew(earned: StudentBadge[]): void {
    const studentId = this.auth.currentUser()?.id;
    let storage: Storage | undefined;
    try {
      storage = this.document.defaultView?.localStorage;
    } catch {
      storage = undefined;
    }
    if (!studentId || !storage) return;
    const key = seenKey(this.courseCohortId(), studentId);
    const seen = readSeen(storage, key);
    const fresh = newlyEarned(earned, seen);
    const remembered = writeSeen(storage, key, [...(seen ?? []), ...earned.map(b => b.badgeId)]);
    if (fresh.length > 0 && remembered) {
      this.celebrated.set(fresh);
      this.celebrationOpen.set(true);
    }
  }

  /** Closes the celebration and takes the student to their earned badges. */
  protected viewEarned(): void {
    this.celebrationOpen.set(false);
    const section = this.earnedSection()?.nativeElement;
    if (!section) return;
    const reduced = this.document.defaultView?.matchMedia?.(
      '(prefers-reduced-motion: reduce)',
    ).matches;
    section.scrollIntoView({ block: 'start', behavior: reduced ? 'auto' : 'smooth' });
    section.focus({ preventScroll: true });
  }

  protected readonly pending = computed(() => {
    this.i18n.lang();
    const themeKey = this.insigniaThemeKey();
    return (this.badges.value()?.pending ?? []).map(b =>
      badgeShowcaseItem(
        this.i18n,
        this.regional,
        this.withNode(b),
        false,
        insignia3dImageOf(b.code, themeKey, b.iconTier),
      ),
    );
  });
}
