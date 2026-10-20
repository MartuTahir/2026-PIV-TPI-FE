import { effect, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

/**
 * Leave protection shared by the pages that hold a form (goals, offers). Create it as a field of the page
 * (it needs an injection context). The page supplies whether the form is dirty, shows the
 * confirmation while `pendingUrl()` is set, and calls `leaveAfterSave` once a save succeeds.
 */
export class FormLeave {
  private readonly router = inject(Router);
  /** URL held back while the confirmation is open; confirming resumes it. */
  readonly pendingUrl = signal<string | null>(null);
  /** Lets one navigation through the guard, whatever its outcome. */
  private allowed = false;
  /** The held navigation came from the browser's Back/Forward buttons. */
  private pendingFromHistory = false;

  constructor(private readonly isDirty: () => boolean) {
    // Reload and tab close: the browser shows its own prompt. In-app navigation uses the guard.
    effect(onCleanup => {
      if (!this.isDirty() || typeof window === 'undefined') return;
      const handler = (event: BeforeUnloadEvent): void => {
        event.preventDefault();
        event.returnValue = '';
      };
      window.addEventListener('beforeunload', handler);
      onCleanup(() => window.removeEventListener('beforeunload', handler));
    });
  }

  /** Route guard hook: true when the page can be left, otherwise opens the confirmation. */
  canLeave(targetUrl: string): boolean {
    if (this.allowed || !this.isDirty()) return true;
    if (this.pendingUrl() === null) {
      this.pendingUrl.set(targetUrl);
      this.pendingFromHistory = this.router.currentNavigation()?.trigger === 'popstate';
    }
    return false;
  }

  /**
   * Leaves through the held navigation.
   *
   * History, with entries [P, A, E] and the browser on E (the editor):
   * pressing Back moves the browser to A, but the guard cancels. With the router's default
   * `canceledNavigationResolution: 'replace'` the cancel rewrites that entry to E, leaving
   * [P, E*, E] with the browser on E*. Resuming with a plain push would give [P, E*, A], so
   * the next Back would reopen the discarded editor. Replacing E* with A gives [P, A, E]
   * on A, and the next Back reaches P. Links, Cancel and menu navigations are pushes
   * that the router never rewrote, so they keep pushing.
   */
  confirm(): void {
    const url = this.pendingUrl();
    const replaceUrl = this.pendingFromHistory;
    this.pendingUrl.set(null);
    this.pendingFromHistory = false;
    if (url === null) return;
    void this.navigateAllowed(() => this.router.navigateByUrl(url, { replaceUrl }));
  }

  /** Stays on the page with the form untouched. */
  stay(): void {
    this.pendingUrl.set(null);
    this.pendingFromHistory = false;
  }

  /** Navigates away after a successful save, without asking. */
  leaveAfterSave(commands: unknown[]): void {
    void this.navigateAllowed(() => this.router.navigate(commands));
  }

  private navigateAllowed(navigate: () => Promise<boolean>): Promise<boolean> {
    this.allowed = true;
    return navigate().finally(() => {
      this.allowed = false;
    });
  }
}
