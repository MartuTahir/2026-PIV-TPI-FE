import {
  ChangeDetectionStrategy,
  Component,
  afterNextRender,
  ElementRef,
  computed,
  effect,
  inject,
  Injector,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';

import { filter, fromEvent, skip } from 'rxjs';

import { MARKET_FIXED_VIEWPORT_QUERY } from '../market-viewport.constants';
import { AuthService } from '../../auth/auth.service';
import { RepoCreatingOverlayComponent } from '../../../features/challenges/ui/repo-creating-overlay/repo-creating-overlay.component';
import { ChallengeAttemptService } from '../../../features/roadmap/data-access/challenge-attempt/challenge-attempt.service';
import { TermsNoticeSyncService } from '../../../features/auth/data-access/terms-notice-sync.service';
import { TPipe } from '../../i18n';
import { OrganizationContextService } from '../../organization/organization-context.service';
import { organizationBrandName } from '../../organization/organization.models';
import {
  isPlatformRoute,
  organizationPathPrefix,
  scopeOrganizationPath,
} from '../../organization/organization-route.util';
import { PermissionsService } from '../../services/permissions.service';
import { pollEvery } from '../../utils/poll-every';
import { TokenStoreService } from '../../services/token-store.service';
import { BottomNavComponent } from '../bottom-nav/bottom-nav.component';
import { NavIconSpriteComponent } from '../nav-icon-sprite/nav-icon-sprite.component';
import {
  injectCurrentUrl,
  navigationForRole,
  platformNavigation,
  primaryRole,
} from '../navigation/navigation';
import { SidebarComponent } from '../sidebar/sidebar.component';
import { TopbarComponent, TopbarUser } from '../topbar/topbar.component';

/** How often the shell asks whether the terms have news; quiet, and paused while the tab is hidden. */
const TERMS_SYNC_MS = 60_000;

/**
 * Shell for every authenticated route, as in the redesign mock: full-height icon rail
 * on the left, top bar with notifications and the account menu, and the active feature
 * underneath. On small screens the rail becomes a bottom tab bar.
 */
@Component({
  selector: 'app-main-layout',
  host: {
    '[style.--shell-side-panel-width]': "panelWidthPercent() + 'vw'",
    '[style.--shell-header-height.px]': 'headerHeight()',
  },
  standalone: true,
  imports: [
    RouterOutlet,
    TPipe,
    NavIconSpriteComponent,
    SidebarComponent,
    TopbarComponent,
    BottomNavComponent,
    RepoCreatingOverlayComponent,
  ],
  template: `
    <a
      class="skip-link"
      href="#main"
      [attr.inert]="creatingRepo() ? '' : null"
      (click)="skipToMain($event)"
    >
      {{ 'navbar.skipToContent' | t }}
    </a>
    <app-nav-icon-sprite />

    <div
      class="shell"
      [class.market-fixed-viewport]="marketFixedViewport()"
      [attr.inert]="creatingRepo() ? '' : null"
    >
      <app-sidebar
        [navigation]="navigation()"
        [brandName]="brandName()"
        [brandLogoUrl]="brandLogoUrl()"
        [routePrefix]="organizationRoutePrefix()"
      />
      <div class="shell-col">
        <app-topbar
          #topbar
          [user]="user()"
          [homePath]="homePath()"
          [brandName]="brandName()"
          [brandLogoUrl]="brandLogoUrl()"
          [routePrefix]="organizationRoutePrefix()"
          [isPlatform]="isPlatform()"
          [termsPending]="termsPending()"
          (signOut)="signOut()"
          (photoExpired)="refreshAvatar()"
        />
        <main id="main" class="content" tabindex="-1" #main>
          <router-outlet />
        </main>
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

    <!-- TEMP: remove once cached-template integration lands -->
    @if (creatingRepo()) {
      <div class="repo-creating-host">
        <app-repo-creating-overlay [challengeName]="creatingRepoName()" />
      </div>
    }

    <app-bottom-nav
      [items]="navigation().primary"
      [secondary]="navigation().secondary"
      [routePrefix]="organizationRoutePrefix()"
      [attr.inert]="creatingRepo() ? '' : null"
    />
  `,
  styles: [
    `
      /* Solid layer over the whole viewport: above the shell (z 100-101), the 3D world and the bottom nav. */
      .repo-creating-host {
        position: fixed;
        inset: 0;
        z-index: 1000;
        background: var(--tpi-bg);
      }

      :host {
        --shell-header-height: 3.5rem;
        /* Pages that run edge to edge (the arcade attempt) cancel these instead of repeating them. */
        --shell-rail-width: 64px;
        --shell-pad-top: 22px;
        --shell-pad-inline: 32px;
        --shell-pad-bottom: 32px;
        /* Gap between the top-level blocks of a page (the Ranking margins); pages inherit it. */
        --page-gap: 1.25rem;
        display: block;
        min-height: 100vh;
        background-color: var(--bg-app);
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

      @media (width <= 820px) {
        .shell {
          display: block;
        }

        :host {
          --shell-rail-width: 0px;
          --shell-pad-top: 18px;
          --shell-pad-inline: 16px;
          --shell-pad-bottom: 84px;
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
  private readonly router = inject(Router);
  // TEMP: remove once cached-template integration lands
  private readonly challengeAttempts = inject(ChallengeAttemptService);
  protected readonly creatingRepo = this.challengeAttempts.creatingRepo;
  protected readonly creatingRepoName = this.challengeAttempts.creatingRepoName;
  private readonly main = viewChild.required<ElementRef<HTMLElement>>('main');
  private readonly topbar = viewChild('topbar', { read: ElementRef<HTMLElement> });
  protected readonly panelWidthPercent = signal(36);
  protected readonly headerHeight = signal(56);
  protected readonly marketFixedViewport = signal(false);
  private readonly currentUrl = injectCurrentUrl();
  protected readonly isPlatform = computed(() => isPlatformRoute(this.currentUrl()));
  protected readonly organizationRoutePrefix = computed(() =>
    organizationPathPrefix(this.currentUrl()),
  );
  protected readonly brandName = computed(() =>
    this.isPlatform() || !this.organizationRoutePrefix()
      ? 'TUP'
      : organizationBrandName(this.organizationContext.organization()) || 'TUP',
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

  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  // TEMP: remove once cached-template integration lands
  private focusBeforeOverlay: HTMLElement | null = null;

  constructor() {
    // TEMP: remove once cached-template integration lands. The shell goes inert under the
    // overlay, so remember where the focus was and bring it back when the overlay closes.
    effect(() => {
      const showing = this.creatingRepo();
      untracked(() => {
        if (showing) {
          const active = this.document.activeElement;
          this.focusBeforeOverlay =
            active instanceof HTMLElement && active !== this.document.body ? active : null;
          return;
        }
        const previous = this.focusBeforeOverlay;
        this.focusBeforeOverlay = null;
        if (previous) {
          afterNextRender(() => previous.isConnected && previous.focus(), {
            injector: this.injector,
          });
        }
      });
    });
    // An admin scheduling a version must reach people who are already inside: read the flag
    // again, silently, so the dots show up without a reload.
    this.termsSync.check();
    pollEvery(() => this.termsSync.check(), {
      intervalMs: TERMS_SYNC_MS,
      isBusy: this.termsSync.isBusy,
    });
    if (typeof globalThis.matchMedia === 'function') {
      const marketViewport = globalThis.matchMedia(MARKET_FIXED_VIEWPORT_QUERY);
      this.marketFixedViewport.set(marketViewport.matches);
      fromEvent<MediaQueryListEvent>(marketViewport, 'change')
        .pipe(takeUntilDestroyed())
        .subscribe(event => this.marketFixedViewport.set(event.matches));
    }
    effect(onCleanup => {
      const host = this.topbar()?.nativeElement as HTMLElement | undefined;
      const header = host?.querySelector('header');
      if (!header || typeof ResizeObserver === 'undefined') return;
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
    const prefix = this.organizationRoutePrefix();
    const loginPath = this.isPlatform() ? '/platform/login' : prefix ? `${prefix}/login` : '/login';
    this.authService.logout().subscribe({
      next: () => void this.router.navigateByUrl(loginPath),
      error: () => void this.router.navigateByUrl(loginPath),
    });
  }
}
