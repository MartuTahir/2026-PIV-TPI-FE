import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

import { MeResponse, Role, SessionClaims } from '../models/auth.model';
import { organizationLoginTree } from '../organization/organization-route.util';

const BROADCAST_CHANNEL_NAME = 'fu-auth';
const SESSION_CLEARED = 'session-cleared';
const SESSION_CHANGED = 'session-changed';

function claimsFromMe(me: MeResponse): SessionClaims {
  return {
    sub: me.id,
    roles: [me.role],
    est: me.accountStatus,
    pwd: me.mustChangePassword,
    onb: me.firstLogin,
    organizationId: me.organizationId,
    organizationSlug: me.organizationSlug ?? null,
    termsReacceptanceRequired: me.termsReacceptanceRequired ?? false,
    newerTermsAvailable: me.newerTermsAvailable ?? false,
    termsEnforcementDate: me.currentTermsEnforcementDate ?? null,
    gitLinkRequired: me.gitLinkRequired ?? true,
  };
}

/**
 * In-memory session state — never persisted. Tokens travel in HttpOnly
 * cookies (fu_at/fu_rt): the browser attaches them on every request and JS
 * can't read, write or delete them. There's nothing to store here and no JWT
 * to decode.
 *
 * Consequence: on page reload there's no synchronous way to know whether
 * there's a session — the server has to be asked (GET /api/users/me).
 * AuthService.restoreSession() does that on app boot (see app.config.ts).
 *
 * Gate claims (est/pwd/onb) reflect the state as of the last call to /me
 * (login, refresh, or the bootstrap), not necessarily the current instant —
 * the backend is what actually enforces it on every request. patchClaims()
 * still exists for the same optimistic shortcut as always: reflect in the UI
 * that onboarding finished without waiting for a round-trip.
 *
 * With no more localStorage there's no `storage` event to sync tabs: without
 * this, logging out in tab A leaves tab B showing the logged-in UI until it
 * fires a request and gets a 401 back. clear() notifies the other tabs of the
 * same origin over BroadcastChannel so they find out immediately — see
 * clearRemote().
 */
@Injectable({ providedIn: 'root' })
export class TokenStoreService {
  private readonly router = inject(Router, { optional: true });
  private readonly channel =
    typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(BROADCAST_CHANNEL_NAME) : null;

  private readonly _claims = signal<SessionClaims | null>(null);
  private readonly _authenticated = signal(false);
  private readonly _scopeRevision = signal(0);
  private remoteSessionCleanup: (() => void) | null = null;

  readonly claims = this._claims.asReadonly();
  readonly isAuthenticated = this._authenticated.asReadonly();
  readonly scopeRevision = this._scopeRevision.asReadonly();

  readonly roles = computed<Role[]>(() => this._claims()?.roles ?? []);
  readonly isAdmin = computed(() => this.roles().includes('ADMIN'));
  readonly accountStatus = computed(() => this._claims()?.est ?? null);
  readonly mustChangePassword = computed(() => this._claims()?.pwd ?? false);
  readonly onboardingPending = computed(() => this._claims()?.onb ?? false);
  readonly gitLinkRequired = computed(() => this._claims()?.gitLinkRequired ?? true);
  readonly userId = computed(() => this._claims()?.sub ?? null);
  readonly organizationId = computed(() => this._claims()?.organizationId);
  readonly organizationSlug = computed(() => this._claims()?.organizationSlug ?? null);
  readonly termsReacceptanceRequired = computed(
    () => this._claims()?.termsReacceptanceRequired ?? false,
  );
  readonly newerTermsAvailable = computed(() => this._claims()?.newerTermsAvailable ?? false);
  /**
   * A newer terms version is waiting that this account neither accepted nor dismissed, and
   * nothing blocks it yet (a blocked account is sent to the gate instead). Drives the dots.
   */
  readonly termsNoticePending = computed(
    () => this.newerTermsAvailable() && !this.termsReacceptanceRequired(),
  );
  readonly termsEnforcementDate = computed(() => this._claims()?.termsEnforcementDate ?? null);

  constructor() {
    this.channel?.addEventListener('message', (event: MessageEvent) => {
      if (event.data === SESSION_CLEARED) this.clearRemote();
      if (this.isSessionChangedMessage(event.data)) this.handleRemoteSessionChange(event.data);
    });
    // The root injector lives as long as the tab, so this only matters for injectors that are
    // destroyed (TestBed): a leaked channel keeps receiving the logouts of unrelated instances.
    inject(DestroyRef).onDestroy(() => this.channel?.close());
  }

  /** Registers auth-layer cleanup for remote session changes, including timers. */
  registerRemoteSessionCleanup(cleanup: () => void): void {
    this.remoteSessionCleanup = cleanup;
  }

  /** Single place where role arithmetic happens — see PermissionsService. */
  hasAnyRole(allowed: Role[]): boolean {
    return this.roles().some(role => allowed.includes(role));
  }

  /** After login, refresh, or the app bootstrap: populates the session from /me. */
  setFromMe(me: MeResponse): void {
    const claims = claimsFromMe(me);
    if (this.identityKey(this._claims()) !== this.identityKey(claims)) {
      this._scopeRevision.update(revision => revision + 1);
    }
    this._claims.set(claims);
    this._authenticated.set(true);
    this.channel?.postMessage({
      type: SESSION_CHANGED,
      userId: me.id,
      organizationId: me.organizationId ?? null,
      organizationSlug: me.organizationSlug ?? null,
    });
  }

  /**
   * Marks a session as present WITHOUT waiting for /me. Needed because /me
   * can fail with a 403 gate (pending account, onboarding) for a perfectly
   * authenticated account — and authGuard, which only looks at
   * isAuthenticated(), has to let it through to /account-pending or
   * /onboarding in that case. Without this, the interceptor redirects there
   * and authGuard bounces straight back to /login, because setFromMe() was
   * never called.
   */
  markSessionEstablished(): void {
    this._authenticated.set(true);
  }

  /** Partial merge with no network call — optimistic shortcut after finishing onboarding. */
  patchClaims(partial: Partial<SessionClaims>): void {
    const current = this._claims();
    if (current) {
      this._claims.set({ ...current, ...partial });
    }
  }

  /**
   * Every caller of clear() (logout, the interceptor on session-closed/
   * -superseded/not-authenticated, reLogin from account-pending, the password
   * change) already navigates to /login on its own in ITS tab — see
   * app-shell.logout(), auth.interceptor.ts, account-pending.ts,
   * change-password.ts. That's why clear() doesn't navigate: it only notifies
   * the other tabs, and clearRemote() is what does it for them.
   */
  clear(options: { broadcast?: boolean } = {}): void {
    if (this._claims() || this._authenticated()) {
      this._scopeRevision.update(revision => revision + 1);
    }
    this._claims.set(null);
    this._authenticated.set(false);
    if (options.broadcast ?? true) {
      this.channel?.postMessage(SESSION_CLEARED);
    }
  }

  /** Reacts to another tab's notification: clears local state and, unlike
   * clear(), navigates — there was no request here that already sent it. */
  private clearRemote(): void {
    const currentUrl = this.router?.url ?? '';
    const slug = this.organizationSlug();
    if (this.remoteSessionCleanup) this.remoteSessionCleanup();
    else this.clear({ broadcast: false });
    if (this.router && !currentUrl.includes('/login')) {
      void this.router.navigateByUrl(
        organizationLoginTree(this.router, currentUrl, slug, 'session-closed'),
      );
    }
  }

  private isSessionChangedMessage(value: unknown): value is {
    type: typeof SESSION_CHANGED;
    userId: string;
    organizationId: string | null;
    organizationSlug: string | null;
  } {
    return (
      typeof value === 'object' &&
      value !== null &&
      (value as Record<string, unknown>)['type'] === SESSION_CHANGED &&
      typeof (value as Record<string, unknown>)['userId'] === 'string'
    );
  }

  private handleRemoteSessionChange(message: {
    userId: string;
    organizationId: string | null;
    organizationSlug: string | null;
  }): void {
    const current = this._claims();
    if (!current && !this._authenticated()) return;
    if (
      current?.sub === message.userId &&
      current.organizationId === message.organizationId &&
      current.organizationSlug === message.organizationSlug
    ) {
      return;
    }
    if (current || this._authenticated()) {
      this._scopeRevision.update(revision => revision + 1);
      this._claims.set(null);
      this._authenticated.set(false);
    }
    if (typeof location !== 'undefined') location.reload();
  }

  private identityKey(claims: SessionClaims | null): string | null {
    return claims ? `${claims.organizationId ?? 'platform'}:${claims.sub}` : null;
  }
}
