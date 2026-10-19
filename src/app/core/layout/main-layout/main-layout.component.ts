import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';

import { filter, fromEvent, skip } from 'rxjs';

import { MARKET_FIXED_VIEWPORT_QUERY } from '../market-viewport.constants';
import { AuthService } from '../../auth/auth.service';
import { TermsService } from '../../../features/auth/data-access/terms.service';
import { TermsNoticeBannerComponent } from '../../../features/auth/ui/terms-notice-banner/terms-notice-banner.component';
import { TPipe } from '../../i18n';
import { PermissionsService } from '../../services/permissions.service';
import { TokenStoreService } from '../../services/token-store.service';
import { BottomNavComponent } from '../bottom-nav/bottom-nav.component';
import { NavIconSpriteComponent } from '../nav-icon-sprite/nav-icon-sprite.component';
import { backofficeNavigation, NAVIGATION_BY_ROLE, primaryRole } from '../navigation/navigation';
import { SidebarComponent } from '../sidebar/sidebar.component';
import { TopbarComponent, TopbarUser } from '../topbar/topbar.component';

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
    TermsNoticeBannerComponent,
  ],
  template: `
    <a class="skip-link" href="#main" (click)="skipToMain($event)">
      {{ 'navbar.skipToContent' | t }}
    </a>
    <app-nav-icon-sprite />

    <div class="shell" [class.market-fixed-viewport]="marketFixedViewport()">
      <app-sidebar [navigation]="navigation()" />
      <div class="shell-col">
        <app-topbar
          #topbar
          [user]="user()"
          [homePath]="navigation().primary[0]?.path ?? '/dashboard'"
          (signOut)="signOut()"
          (photoExpired)="refreshAvatar()"
        />
        <app-terms-notice-banner
          [visible]="termsNoticeVisible()"
          [doc]="termsNoticeDoc()"
          [dismissing]="termsNoticeDismissing()"
          [accepting]="termsNoticeAccepting()"
          [error]="termsNoticeError()"
          (dismiss)="dismissTermsNotice()"
          (acceptNow)="acceptTermsNoticeNow()"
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
        [attr.title]="'navbar.panel.resizeHelp' | t"
        (pointerdown)="startPanelResize($event)"
        (pointermove)="movePanelResize($event)"
        (pointerup)="stopPanelResize($event)"
        (pointercancel)="stopPanelResize($event)"
        (lostpointercapture)="resizing = false"
        (keydown)="onPanelResizeKeydown($event)"
      ></div>
    </div>

    <app-bottom-nav [items]="navigation().primary" [secondary]="navigation().secondary" />
  `,
  styles: [
    `
      :host {
        --shell-header-height: 3.5rem;
        /* Pages that run edge to edge (the arcade attempt) cancel these instead of repeating them. */
        --shell-rail-width: 64px;
        --shell-pad-top: 22px;
        --shell-pad-inline: 32px;
        --shell-pad-bottom: 32px;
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
  private readonly termsService = inject(TermsService);
  private readonly permissions = inject(PermissionsService);
  private readonly router = inject(Router);
  private readonly main = viewChild.required<ElementRef<HTMLElement>>('main');
  private readonly topbar = viewChild('topbar', { read: ElementRef<HTMLElement> });
  protected readonly panelWidthPercent = signal(36);
  protected readonly headerHeight = signal(56);
  protected readonly marketFixedViewport = signal(false);
  protected resizing = false;

  /** Whether the session claims call for the terms notice at all (scenarios 4a/5a). */
  private readonly termsNoticeWanted = computed(
    () => this.tokenStore.newerTermsAvailable() && !this.tokenStore.termsReacceptanceRequired(),
  );
  private readonly currentTermsResource = this.termsService.currentTermsResource(
    this.termsNoticeWanted,
  );
  protected readonly termsNoticeDoc = computed(() => this.currentTermsResource.value());
  protected readonly termsNoticeVisible = computed(
    () => this.termsNoticeWanted() && !!this.termsNoticeDoc(),
  );
  protected readonly termsNoticeDismissing = signal(false);
  protected readonly termsNoticeAccepting = signal(false);
  protected readonly termsNoticeError = signal(false);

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

  /** The Backoffice roles get the groups they may open; the others, their fixed navigation. */
  protected readonly navigation = computed(() => {
    const role = primaryRole(this.tokenStore.roles());
    return role === 'ADMIN' || role === 'GESTOR'
      ? backofficeNavigation(capability => this.permissions.can(capability))
      : NAVIGATION_BY_ROLE[role];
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
    this.authService.logout().subscribe({
      next: () => void this.router.navigateByUrl('/login'),
      error: () => void this.router.navigateByUrl('/login'),
    });
  }

  /** "Entendido": marks the notice seen without formally accepting it (scenarios 4a/5a). */
  protected dismissTermsNotice(): void {
    if (this.termsNoticeDismissing()) return;
    this.termsNoticeDismissing.set(true);
    this.termsNoticeError.set(false);
    this.termsService.dismissTermsNotice().subscribe({
      next: () => {
        this.termsNoticeDismissing.set(false);
        this.tokenStore.patchClaims({ newerTermsAvailable: false });
      },
      error: () => {
        this.termsNoticeDismissing.set(false);
        this.termsNoticeError.set(true);
      },
    });
  }

  /** "Aceptar ya mismo": accepts ahead of the enforcementDate, while there's still time. */
  protected acceptTermsNoticeNow(): void {
    const versionCode = this.termsNoticeDoc()?.versionCode;
    if (!versionCode || this.termsNoticeAccepting()) return;
    this.termsNoticeAccepting.set(true);
    this.termsNoticeError.set(false);
    this.termsService.acceptTerms(versionCode).subscribe({
      next: () => {
        this.termsNoticeAccepting.set(false);
        this.tokenStore.patchClaims({
          newerTermsAvailable: false,
          termsReacceptanceRequired: false,
        });
      },
      error: () => {
        this.termsNoticeAccepting.set(false);
        this.termsNoticeError.set(true);
      },
    });
  }
}
