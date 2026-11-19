import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter, map } from 'rxjs';

import {
  GenericButtonStyle,
  GenericCoursePill,
  GenericIcon,
  GenericItemIcon,
  GenericXpBar,
} from '@2026-p4-fe/ui';

import { RegionalFormatService } from '../../format';
import { valueOr } from '../../http';
import { I18nPort, TPipe } from '../../i18n';
import {
  scopeOrganizationPath,
  stripOrganizationRoutePrefix,
} from '../../organization/organization-route.util';
import { AccountingService } from '../../../features/accounting/data-access/accounting.service';
import { CourseAccountingService } from '../../../features/accounting/data-access/course-accounting.service';
import { CohortContextFacade } from '../../../features/courses/data-access/cohort-context.facade';
import { cohortDisplayName } from '../../../features/courses/data-access/cohort-settings.models';
import { AgentChatBubbleService } from '../../../features/courses/ui/course-agent-chat/agent-chat-bubble.service';

/**
 * Student course pill in the global topbar: shows level, course name, lives and coins, and opens
 * a dropdown with XP progress, stats, and quick course links (Adventure Mode, badges, backpack).
 */
@Component({
  selector: 'app-course-pill-menu',
  standalone: true,
  imports: [
    RouterLink,
    GenericButtonStyle,
    GenericCoursePill,
    GenericIcon,
    GenericItemIcon,
    GenericXpBar,
    TPipe,
  ],
  templateUrl: './course-pill-menu.component.html',
  styleUrl: './course-pill-menu.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:click)': 'onDocumentClick($event)',
    '(document:keydown.escape)': 'closeMenu(true)',
  },
})
export class CoursePillMenuComponent {
  readonly routePrefix = input('');

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly router = inject(Router);
  private readonly facade = inject(CohortContextFacade);
  private readonly accounting = inject(AccountingService);
  private readonly courseAccountingService = inject(CourseAccountingService);
  private readonly regionalFormat = inject(RegionalFormatService);
  private readonly i18n = inject(I18nPort);
  private readonly agentBubble = inject(AgentChatBubbleService);

  private readonly pillHost = viewChild<ElementRef<HTMLElement>>('pillHost');
  protected readonly menuOpen = signal(false);

  private readonly currentUrl = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map(event => event.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );

  /** Active student cohort when the current route is inside that course's shell (excluding global sections like Tienda). */
  protected readonly activeCohort = computed(() => {
    const cohort = this.facade.cohort();
    if (!cohort || !this.facade.isStudent()) return null;
    const cleanUrl = stripOrganizationRoutePrefix(this.currentUrl().split(/[?#]/, 1)[0]);
    const coursePrefix = `/courses/${cohort.id}`;
    if (cleanUrl !== coursePrefix && !cleanUrl.startsWith(`${coursePrefix}/`)) return null;
    if (
      cleanUrl === `${coursePrefix}/market` ||
      cleanUrl.startsWith(`${coursePrefix}/market/`) ||
      cleanUrl === `${coursePrefix}/inventory` ||
      cleanUrl.startsWith(`${coursePrefix}/inventory/`)
    ) {
      return null;
    }
    return cohort;
  });

  private readonly courseAccounting = this.courseAccountingService.courseAccounting(
    () => this.activeCohort()?.id,
  );

  protected readonly fullCourseName = computed(() => {
    const cohort = this.activeCohort();
    return cohort ? cohortDisplayName(cohort) : '';
  });

  protected readonly courseStats = computed(() => {
    const cohort = this.activeCohort();
    if (!cohort) return null;
    const detail = this.courseAccounting.value();
    if (detail) {
      return {
        level: detail.xpUnavailable ? 1 : detail.level,
        lives: detail.lives,
        coins: detail.coins,
        currentXp: detail.xpUnavailable ? undefined : detail.currentXp,
        levelXp: detail.xpUnavailable ? undefined : detail.levelXp,
      };
    }
    const balance = valueOr(this.accounting.userAccounting, undefined)?.courses.find(
      c => c.courseId === cohort.id,
    );
    if (!balance) return null;
    return {
      level: 1,
      lives: balance.lives,
      coins: balance.coins,
      currentXp: undefined,
      levelXp: undefined,
    };
  });

  protected readonly formattedCoins = computed(() => {
    const stats = this.courseStats();
    return stats ? this.regionalFormat.number(stats.coins) : null;
  });

  protected readonly hasXp = computed(() => {
    const stats = this.courseStats();
    return stats?.currentXp !== undefined && stats.levelXp !== undefined;
  });

  protected readonly lang = this.i18n.lang;
  protected readonly agentAvailable = this.agentBubble.available;
  protected readonly agentHidden = this.agentBubble.hidden;

  protected toggleMenu(): void {
    this.menuOpen.update(open => !open);
  }

  protected closeMenu(restoreFocus = false): void {
    if (!this.menuOpen()) return;
    this.menuOpen.set(false);
    if (restoreFocus) {
      this.pillHost()?.nativeElement.querySelector('button')?.focus();
    }
  }

  protected onDocumentClick(event: Event): void {
    if (!this.menuOpen()) return;
    const target = event.target as Node | null;
    if (target && !this.host.nativeElement.contains(target)) {
      this.menuOpen.set(false);
    }
  }

  protected scopePath(path: string): string {
    return scopeOrganizationPath(this.routePrefix(), path);
  }

  protected showAgent(): void {
    this.agentBubble.show();
    this.closeMenu();
  }
}
