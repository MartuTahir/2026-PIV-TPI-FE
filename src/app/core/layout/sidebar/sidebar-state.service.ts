import { Injectable, computed, signal } from '@angular/core';

/** Browser key of the collapsed state; a layout preference, never anything about the session. */
export const SIDEBAR_COLLAPSED_KEY = 'tpi-shell-sidebar-collapsed';

/** Width the shell reserves for the sidebar in each state, shared with `--shell-rail-width`. */
export const SIDEBAR_WIDTH = { collapsed: '64px', expanded: '232px' } as const;

/**
 * Whether the shell sidebar shows only the icons (collapsed) or the icons with their labels.
 * The choice is remembered per browser, so the person finds the menu as they left it; when the
 * browser blocks storage the sidebar still works, it just opens expanded every time.
 */
@Injectable({ providedIn: 'root' })
export class SidebarStateService {
  readonly collapsed = signal(readCollapsed());
  /** CSS width of the sidebar for its current state. */
  readonly width = computed(() =>
    this.collapsed() ? SIDEBAR_WIDTH.collapsed : SIDEBAR_WIDTH.expanded,
  );

  toggle(): void {
    this.collapsed.update(collapsed => !collapsed);
    persistCollapsed(this.collapsed());
  }
}

function readCollapsed(): boolean {
  try {
    return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === '1';
  } catch {
    return false;
  }
}

function persistCollapsed(collapsed: boolean): void {
  try {
    localStorage.setItem(SIDEBAR_COLLAPSED_KEY, collapsed ? '1' : '0');
  } catch {
    // Remembering the state is optional.
  }
}
