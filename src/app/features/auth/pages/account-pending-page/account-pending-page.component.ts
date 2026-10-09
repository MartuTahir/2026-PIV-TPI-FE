import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { GenericButton, GenericModal, GenericTitle } from '@2026-p4-fe/ui';
import { AuthService } from '../../../../core/auth/auth.service';
import { TokenStoreService } from '../../../../core/services/token-store.service';
import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';

type CheckState = 'idle' | 'checking' | 'still-pending' | 'now-active';

/**
 * Pending account gate screen. Shown when the session exists but the account
 * is not fully active yet (email verification pending, or padrón validation
 * still in progress on the Cursos side).
 */
@Component({
  selector: 'app-account-pending-page',
  standalone: true,
  imports: [OverlayFocusDirective, GenericButton, GenericModal, GenericTitle],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './account-pending-page.component.html',
  styles: [
    `
      .account-pending {
        min-height: 100vh;
        display: grid;
        place-items: center;
        padding: 2rem;
      }
      .account-pending__card {
        max-width: 28rem;
        width: 100%;
        text-align: center;
        padding: 2.5rem;
        border: 1px solid var(--tpi-border, #ddd);
        border-radius: 12px;
        background: var(--tpi-surface, #fff);
      }
      .account-pending__emoji {
        font-size: 3rem;
        margin-bottom: 1rem;
      }
      .account-pending__title {
        display: block;
        margin: 0 0 0.5rem;
      }
      .account-pending__subtitle {
        margin: 0 0 1rem;
        font-weight: 600;
        color: var(--tpi-text, inherit);
      }
      .account-pending__copy {
        margin: 0 0 1.5rem;
        font-size: 0.875rem;
        color: var(--tpi-text-secondary, #666);
      }
      .account-pending__alert {
        margin: 0 0 1.5rem;
        padding: 0.75rem 1rem;
        border-radius: 8px;
        font-size: 0.875rem;
      }
      .account-pending__alert--warning {
        background: color-mix(in srgb, var(--tpi-primary, #0056b3) 15%, transparent);
        color: var(--tpi-text, inherit);
      }
      .account-pending__alert--success {
        background: color-mix(in srgb, var(--tpi-success, #2e7d32) 15%, transparent);
        color: var(--tpi-text, inherit);
      }
      .account-pending__action {
        width: 100%;
        margin-top: 0.75rem;
      }
      .confirm-actions {
        display: flex;
        justify-content: flex-end;
        gap: 0.5rem;
      }
    `,
  ],
})
export class AccountPendingPageComponent {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly tokenStore = inject(TokenStoreService);

  protected readonly checkState = signal<CheckState>('idle');
  protected readonly accountStatus = signal(this.tokenStore.accountStatus());
  protected readonly isPendingEmail = computed(() => this.accountStatus() === 'PENDING_EMAIL');
  protected readonly logoutConfirmOpen = signal(false);

  checkStatus(): void {
    this.checkState.set('checking');
    // GET /me always answers, even while this gate is active — it's the
    // only way to see *why* we're blocked, and whether Cursos already
    // validated the padrón asynchronously.
    this.authService.me().subscribe({
      next: me => {
        this.accountStatus.set(me.accountStatus);
        this.checkState.set(me.accountStatus === 'ACTIVE' ? 'now-active' : 'still-pending');
      },
      error: () => this.checkState.set('still-pending'),
    });
  }

  /**
   * Goes back to /login after killing the session on the server. Without the
   * logout, the old session (S1) stays alive in Redis: when the next login
   * mints S2, any delayed request still carrying S1 answers
   * session-superseded and its broadcast takes down even the tab holding the
   * live session.
   */
  reLogin(): void {
    this.authService.logout().subscribe({
      next: () => void this.router.navigateByUrl('/login'),
      error: () => void this.router.navigateByUrl('/login'),
    });
  }

  protected requestLogout(): void {
    this.logoutConfirmOpen.set(true);
  }

  protected cancelLogout(): void {
    this.logoutConfirmOpen.set(false);
  }

  protected confirmLogout(): void {
    this.logoutConfirmOpen.set(false);
    this.reLogin();
  }
}
