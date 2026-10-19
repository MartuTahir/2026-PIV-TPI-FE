import { effect, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

/**
 * Leave protection shared by the create and edit goal pages. Create it as a field of the page
 * (it needs an injection context). The page supplies whether the form is dirty, shows the
 * confirmation while `pendingUrl()` is set, and calls `leaveAfterSave` once a save succeeds.
 */
export class GoalFormLeave {
  private readonly router = inject(Router);
  /** URL held back while the confirmation is open; confirming resumes it. */
  readonly pendingUrl = signal<string | null>(null);
  /** Lets one navigation through the guard, whatever its outcome. */
  private allowed = false;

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
    if (this.pendingUrl() === null) this.pendingUrl.set(targetUrl);
    return false;
  }

  /** Leaves through the held navigation. */
  confirm(): void {
    const url = this.pendingUrl();
    this.pendingUrl.set(null);
    if (url === null) return;
    void this.navigateAllowed(() => this.router.navigateByUrl(url));
  }

  /** Stays on the page with the form untouched. */
  stay(): void {
    this.pendingUrl.set(null);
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
