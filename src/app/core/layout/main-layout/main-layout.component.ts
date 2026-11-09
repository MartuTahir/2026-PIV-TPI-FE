import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';

import { filter, fromEvent, skip } from 'rxjs';

import { GenericCallout } from '@2026-p4-fe/ui';

import { MARKET_FIXED_VIEWPORT_QUERY } from '../market-viewport.constants';
import { signOutLoginPath } from '../../auth/auth-navigation.util';
import { AuthService } from '../../auth/auth.service';
import { TermsNoticeSyncService } from '../../../features/auth/data-access/terms-notice-sync.service';
import { CohortContextFacade } from '../../../features/courses/data-access/cohort-context.facade';
import { AgentChatBubbleService } from '../../../features/courses/ui/course-agent-chat/agent-chat-bubble.service';
import { HelpAssistantComponent } from '../../../features/help/pages/help-assistant/help-assistant.component';
import { NotificationsService } from '../../../features/notifications/data-access/services/notifications.service';
import { BadgeAwardCelebrationHostComponent } from '../../../features/roadmap/ui/badge-award-celebration-host/badge-award-celebration-host.component';
import { TPipe } from '../../i18n';
import { OrganizationContextService } from '../../organization/organization-context.service';
import { organizationBrandName } from '../../organization/organization.models';
import {
  organizationPathPrefix,
  scopeOrganizationPath,
  stripOrganizationRoutePrefix,
} from '../../organization/organization-route.util';
import { PermissionsService } from '../../services/permissions.service';
import { TokenStoreService } from '../../services/token-store.service';
import { BottomNavComponent } from '../bottom-nav/bottom-nav.component';
import { NavIconSpriteComponent } from '../nav-icon-sprite/nav-icon-sprite.component';
import {
  injectCurrentUrl,
  navigationForRole,
  platformNavigation,
  primaryRole,
} from '../navigation/navigation';
import { ShellCrumbsComponent } from '../shell-crumbs/shell-crumbs.component';
import { SidebarStateService } from '../sidebar/sidebar-state.service';
import { SidebarComponent } from '../sidebar/sidebar.component';
import { TopbarComponent, TopbarUser } from '../topbar/topbar.component';

/**
 * Shell for every authenticated route: the sidebar on the left with the destinations of the role
 * (collapsible to an icon rail), the top bar with notifications and the account menu, the
 * breadcrumb line under it and the active feature underneath. On small screens the sidebar
 * becomes a bottom tab bar.
 */
@Component({
  selector: 'app-main-layout',
  host: {
    '[style.--shell-side-panel-width]': "panelWidthPercent() + 'vw'",
    '[style.--shell-header-height.px]': 'headerHeight()',
    '[class.sidebar-collapsed]': 'sidebarState.collapsed()',
  },
  standalone: true,
  imports: [
    RouterOutlet,
    GenericCallout,
    TPipe,
    NavIconSpriteComponent,
    ShellCrumbsComponent,
    SidebarComponent,
    TopbarComponent,
    BottomNavComponent,
    BadgeAwardCelebrationHostComponent,
    HelpAssistantComponent,
  ],
  template: `
    <a class="skip-link" href="#main" (click)="skipToMain($event)">
      {{ 'navbar.skipToContent' | t }}
    </a>
    <app-nav-icon-sprite />

    <div
      class="shell"
      [class.market-fixed-viewport]="marketFixedViewport() && !courseMarketRoute()"
    >
      <app-sidebar
        [navigation]="navigation()"
        [brandName]="brandName()"
        [brandLogoUrl]="brandLogoUrl()"
        [routePrefix]="organizationRoutePrefix()"
        [courseId]="currentCourseId()"
        (signOut)="signOut()"
      />
      <div class="shell-col">
        <div class="shell-header" #header>
          <app-topbar
            [user]="user()"
            [homePath]="homePath()"
            [brandName]="brandName()"
            [brandLogoUrl]="brandLogoUrl()"
            [routePrefix]="organizationRoutePrefix()"
            [isPlatform]="isPlatform()"
            [destinations]="destinations()"
            [termsPending]="termsPending()"
            (signOut)="signOut()"
            (photoExpired)="refreshAvatar()"
          />
          <app-shell-crumbs
            [homePath]="homePath()"
            [routePrefix]="organizationRoutePrefix()"
            [showHome]="!isPlatform()"
          />
        </div>
        @if (showOrganizationSessionNotice()) {
          <generic-callout
            class="organization-session-notice"
            tone="warning"
            [title]="'organization.sessionMismatch.title' | t"
          >
            {{ 'organization.sessionMismatch.description' | t }}
          </generic-callout>
        }
        <main id="main" class="content" tabindex="-1" #main>
          <router-outlet />
        </main>
        @if (!isPlatform() && !agentBubbleShown()) {
          <app-help-assistant />
        }
      </div>
      <div
        class="shell-panel-resize"
        role="separator"
        tabindex="0"
        aria-orientation="vertical"
        aria-controls="shell-side-panel"
        [attr.aria-label]="'navbar.panel.resize' | t"
        [attr.aria-valuenow]="panelWidthPercent()"
        aria-valuemin="28"
        aria-valuemax="58"
        [attr.aria-valuetext]="'navbar.panel.width' | t: { percent: panelWidthPercent() }"
        aria-describedby="shell-panel-resize-help"
        (pointerdown)="startPanelResize($event)"
        (pointermove)="movePanelResize($event)"
        (pointerup)="stopPanelResize($event)"
        (pointercancel)="stopPanelResize($event)"
        (lostpointercapture)="resizing = false"
        (keydown)="onPanelResizeKeydown($event)"
      ></div>
      <!-- The keyboard help is read with the separator instead of living in a native title. -->
      <span id="shell-panel-resize-help" class="tpi-sr-only">
        {{ 'navbar.panel.resizeHelp' | t }}
      </span>
    </div>

    <app-bottom-nav
      [items]="navigation().primary"
      [secondary]="navigation().secondary"
      [routePrefix]="organizationRoutePrefix()"
    />
    <app-badge-award-celebration-host />
  `,
  styles: [
    `
      :host {
        --shell-header-height: 3.5rem;
        /* Width the sidebar takes beside the content; pages that center on the viewport read it. */
        --shell-rail-width: 232px;
        /* Gap between the top-level blocks of a page (the Ranking margins); pages inherit it. */
        --page-gap: 1.25rem;
        display: block;
        min-height: 100vh;
        background-color: var(--bg-app);
      }

      :host(.sidebar-collapsed) {
        --shell-rail-width: 64px;
      }

      .shell {
        display: flex;
        width: 100%;
        min-height: 100vh;
      }

      .shell-col {
        display: flex;
        flex: 1;
        flex-direction: column;
        min-width: 0;
      }

      /* Bar and breadcrumb stay together, so --shell-header-height covers both on fixed-height pages. */
      .shell-header {
        position: sticky;
        top: 0;
        z-index: 30;
        flex: 0 0 auto;
      }

      /* Routed inspectors opt in to a reserved column without blocking the shell. */
      @media (width > 68rem) {
        .shell:has([data-shell-panel='right']) .content {
          width: calc(100% - var(--shell-side-panel-width));
          max-width: none;
          margin-inline: 0;
        }
        .shell:has([data-shell-panel='right']) .shell-panel-resize {
          display: block;
        }
      }

      .shell:has([data-shell-mode='fullbleed'], [data-shell-fullbleed]) {
        height: 100vh;
        height: 100dvh;
        overflow: hidden;
      }

      .shell:has([data-shell-mode='fullbleed'], [data-shell-fullbleed]) .shell-col {
        height: 100%;
        overflow: hidden;
      }

      .shell:has([data-shell-mode='fullbleed'], [data-shell-fullbleed]) .content {
        max-width: none;
        margin: 0;
        padding: 0;
        display: flex;
        flex-direction: column;
        overflow: hidden;
      }

      .shell-panel-resize {
        display: none;
        position: fixed;
        inset-block: var(--shell-header-height) 0;
        inset-inline-end: calc(var(--shell-side-panel-width) - 0.75rem);
        width: 1.5rem;
        z-index: 101;
        cursor: col-resize;
        touch-action: none;
      }
      .shell-panel-resize::after {
        content: '';
        position: absolute;
        inset: 40% 0.625rem;
        border-radius: var(--radius-control);
        background: var(--tpi-border);
      }
      .shell-panel-resize:hover::after,
      .shell-panel-resize:focus-visible::after {
        background: var(--tpi-primary);
      }
      .shell-panel-resize:focus-visible {
        outline: 2px solid var(--tpi-primary);
        outline-offset: -2px;
      }

      .content {
        flex: 1;
        width: 100%;
        min-width: 0;
        max-width: 1600px;
        margin: 0 auto;
        padding: var(--shell-pad-top) var(--shell-pad-inline) var(--shell-pad-bottom);

        /* Only the content takes part in the page-change zoom (styles.css); the shell stays put. */
        view-transition-name: shell-content;
      }

      /* Challenge authoring uses the available viewport instead of the shell's reading width. */
      .content:has(app-challenge-create-page) {
        max-width: none;
        margin-inline: 0;
        display: flex;
        flex-direction: column;
        min-height: calc(
          100dvh - var(--shell-header-height) - var(--shell-pad-top) - var(--shell-pad-bottom)
        );
      }

      .content:has(app-challenge-create-page) > app-challenge-create-page {
        flex: 1;
        min-height: 0;
      }

      .content:has([data-editor-viewport]) {
        max-width: none;
        margin-inline: 0;
        display: flex;
        flex-direction: column;
        min-height: calc(
          100dvh - var(--shell-header-height) - var(--shell-pad-top) - var(--shell-pad-bottom)
        );
      }

      .shell:has([data-editor-viewport]) {
        height: 100dvh;
        min-height: 0;
        overflow: hidden;
      }

      .shell:has([data-editor-viewport]) .shell-col {
        height: 100%;
        min-height: 0;
        overflow: hidden;
      }

      @media (width <= 70rem), (height <= 44rem) {
        .shell:has([data-editor-viewport]) {
          height: auto;
          min-height: 100dvh;
          overflow: visible;
        }

        .shell:has([data-editor-viewport]) .shell-col {
          height: auto;
          min-height: 100dvh;
          overflow: visible;
        }
      }

      .content:focus {
        outline: none;
      }

      .skip-link {
        position: absolute;
        top: 8px;
        left: 8px;
        z-index: 100;
        padding: 8px 14px;
        border-radius: var(--radius-control);
        background: var(--accent-primary-fill);
        color: var(--on-accent-primary);
        font-weight: 700;
        text-decoration: none;
        transform: translateY(-200%);
      }

      .skip-link:focus-visible {
        transform: none;
      }

      /* Shell breakpoint. The mobile --shell-pad-* values in src/styles.css use the same 820px:
         change both. */
      @media (width <= 820px) {
        .shell {
          display: block;
        }

        :host,
        :host(.sidebar-collapsed) {
          --shell-rail-width: 0px;
        }

        .shell:has([data-shell-mode='fullbleed'], [data-shell-fullbleed]) .content {
          padding: 0;
        }
      }

      .shell.market-fixed-viewport:has([data-market-viewport]) {
        height: 100dvh;
        min-height: 0;
        overflow: hidden;
      }
      .shell.market-fixed-viewport:has([data-market-viewport]) .shell-col {
        min-height: 0;
      }
      .shell.market-fixed-viewport:has([data-market-viewport]) .content {
        display: flex;
        flex-direction: column;
        min-height: 0;
        padding: var(--space-4) var(--space-5);
        overflow: hidden;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MainLayoutComponent {
  private readonly authService = inject(AuthService);
  private readonly tokenStore = inject(TokenStoreService);
  private readonly permissions = inject(PermissionsService);
  private readonly termsSync = inject(TermsNoticeSyncService);
  private readonly organizationContext = inject(OrganizationContextService);
  private readonly notifications = inject(NotificationsService);
  private readonly cohortContext = inject(CohortContextFacade);
  private readonly router = inject(Router);
  protected readonly sidebarState = inject(SidebarStateService);
  private readonly agentBubble = inject(AgentChatBubbleService);

  /** The course agent's bubble is on screen: the help assistant waits so both never overlap. */
  protected readonly agentBubbleShown = computed(
    () => this.agentBubble.available() && !this.agentBubble.hidden(),
  );
  private readonly main = viewChild.required<ElementRef<HTMLElement>>('main');
  private readonly header = viewChild.required<ElementRef<HTMLElement>>('header');
  protected readonly panelWidthPercent = signal(36);
  protected readonly headerHeight = signal(56);
  protected readonly marketFixedViewport = signal(false);
  private readonly currentUrl = injectCurrentUrl();
  /** Embedded market pages scroll with the course instead of locking the shell's height. */
  protected readonly courseMarketRoute = computed(() =>
    /^\/courses\/[^/]+\/market(?:\/|$)/.test(stripOrganizationRoutePrefix(this.currentUrl())),
  );
  protected readonly isPlatform = computed(() => this.tokenStore.organizationId() === null);
  /**
   * The course on screen: the segment after `/courses/` once the course layout confirmed it loaded
   * that cohort (`/courses/surveys` and the menu shortcuts never match). The sidebar then links its
   * sections straight to this course instead of going through the last-course shortcut.
   */
  protected readonly currentCourseId = computed(() => {
    const id = /^\/courses\/([^/?#]+)/.exec(stripOrganizationRoutePrefix(this.currentUrl()))?.[1];
    return id && this.cohortContext.cohort()?.id === id ? id : null;
  });
  protected readonly organizationRoutePrefix = computed(() =>
    organizationPathPrefix(this.currentUrl()),
  );
  protected readonly showOrganizationSessionNotice = computed(
    () =>
      this.router.parseUrl(this.currentUrl()).queryParams['notice'] ===
      'organization-session-mismatch',
  );
  protected readonly brandName = computed(() =>
    this.organizationRoutePrefix()
      ? organizationBrandName(this.organizationContext.organization())
      : '',
  );
  protected readonly brandLogoUrl = computed(() =>
    this.isPlatform() || !this.organizationRoutePrefix()
      ? null
      : (this.organizationContext.organization()?.logoUrl ?? null),
  );
  /** A newer terms version is waiting: the account menu points the user to the profile. */
  protected readonly termsPending = this.tokenStore.termsNoticePending;
  protected resizing = false;

  protected startPanelResize(event: PointerEvent): void {
    if (event.button !== 0) return;
    event.preventDefault();
    this.resizing = true;
    const handle = event.currentTarget as HTMLElement;
    handle.focus({ preventScroll: true });
    handle.setPointerCapture(event.pointerId);
  }

  protected movePanelResize(event: PointerEvent): void {
    if (!this.resizing) return;
    this.panelWidthPercent.set(
      Math.round(
        Math.max(28, Math.min(58, ((window.innerWidth - event.clientX) / window.innerWidth) * 100)),
      ),
    );
  }

  protected stopPanelResize(event: PointerEvent): void {
    this.resizing = false;
    const handle = event.currentTarget as HTMLElement;
    if (handle.hasPointerCapture(event.pointerId)) handle.releasePointerCapture(event.pointerId);
  }

  protected onPanelResizeKeydown(event: KeyboardEvent): void {
    const widths: Record<string, number> = {
      ArrowLeft: this.panelWidthPercent() + 2,
      ArrowRight: this.panelWidthPercent() - 2,
      Home: 28,
      End: 58,
    };
    if (!(event.key in widths)) return;
    event.preventDefault();
    this.panelWidthPercent.set(Math.max(28, Math.min(58, widths[event.key])));
  }

  /** The session gets its regular destinations and every Backoffice group its permissions allow. */
  protected readonly navigation = computed(() => {
    if (this.isPlatform()) {
      return platformNavigation(capability => this.permissions.can(capability));
    }
    const role = primaryRole(this.tokenStore.roles());
    return navigationForRole(role, capability => this.permissions.can(capability));
  });

  protected readonly destinations = computed(() => {
    const { primary, secondary } = this.navigation();
    return [...primary, ...secondary];
  });

  protected readonly homePath = computed(() => {
    const path =
      this.navigation().primary[0]?.path ?? (this.isPlatform() ? '/platform' : '/dashboard');
    return scopeOrganizationPath(this.organizationRoutePrefix(), path);
  });

  protected readonly user = computed<TopbarUser | null>(() => {
    const current = this.authService.currentUser();
    if (!current) return null;
    return {
      firstName: current.firstName,
      lastName: current.lastName,
      legajo: current.legajo ?? null,
      avatarUrl: current.avatarUrl ?? null,
      role: primaryRole(this.tokenStore.roles()),
    };
  });

  constructor() {
    // An admin scheduling a version must reach people who are already inside, so the dots show up
    // without a reload. No timer: read the flag when the shell starts, when the live notifications
    // stream (re)connects (it may have missed something while it was down) and the moment a terms
    // notice arrives on it.
    effect(() => {
      this.notifications.termsNotices();
      this.notifications.streamOpens();
      untracked(() => this.termsSync.check());
    });
    if (typeof globalThis.matchMedia === 'function') {
      const marketViewport = globalThis.matchMedia(MARKET_FIXED_VIEWPORT_QUERY);
      this.marketFixedViewport.set(marketViewport.matches);
      fromEvent<MediaQueryListEvent>(marketViewport, 'change')
        .pipe(takeUntilDestroyed())
        .subscribe(event => this.marketFixedViewport.set(event.matches));
    }
    effect(onCleanup => {
      const header = this.header().nativeElement;
      if (typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver(() =>
        this.headerHeight.set(header.getBoundingClientRect().height),
      );
      observer.observe(header);
      onCleanup(() => observer.disconnect());
    });
    // After each in-app navigation, start keyboard and screen reader users at the new content.
    this.router.events
      .pipe(
        filter(event => event instanceof NavigationEnd),
        skip(1),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.main().nativeElement.focus({ preventScroll: true }));
  }

  /** Moves focus to the page content so the next Tab starts there, not in the rail. */
  protected skipToMain(event: Event): void {
    event.preventDefault();
    this.main().nativeElement.focus();
  }

  protected refreshAvatar(): void {
    this.authService.refreshAvatarUrl();
  }

  protected signOut(): void {
    const loginPath = signOutLoginPath(this.router, this.tokenStore);
    this.authService.logout().subscribe({
      next: () => void this.router.navigateByUrl(loginPath),
      error: () => void this.router.navigateByUrl(loginPath),
    });
  }
}
