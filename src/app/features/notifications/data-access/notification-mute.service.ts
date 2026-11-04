import { Injectable, effect, inject, signal } from '@angular/core';

import { onSessionReset } from '../../../core/auth/session-reset';
import type { NotificationPreferenceCategoryCode } from './models/notification-preferences.model';
import { tabForCategory, type NotificationFilterTabId } from './notification-filter-tabs';
import { NotificationPreferencesService } from './services/notification-preferences.service';

/**
 * Categories whose arrival sound is silenced. The choice follows
 * `NotificationPreferencesService` (`/api/notifications/preferences`) and stays
 * in memory for this visit. Logout clears it with the preferences.
 */
@Injectable({ providedIn: 'root' })
export class NotificationMuteService {
  private readonly preferences = inject(NotificationPreferencesService);
  private readonly mutedState = signal<ReadonlySet<NotificationFilterTabId>>(new Set());

  readonly muted = this.mutedState.asReadonly();

  constructor() {
    effect(() => {
      const categories = this.preferences.categories();
      const muted = new Set<NotificationFilterTabId>();
      for (const [code, enabled] of Object.entries(categories)) {
        if (enabled === false) {
          const tab = tabForCategory(code);
          muted.add(tab);
          if (tab === 'GRADES') {
            muted.add('ALERTS');
          }
        }
      }
      this.mutedState.set(muted);
    });
    onSessionReset(() => this.reset());
  }

  isMuted(category: string | null | undefined): boolean {
    return this.mutedState().has(tabForCategory(category));
  }

  toggle(category: string | null | undefined): void {
    const code = preferenceCode(category);
    const nextEnabled = this.isMuted(category);
    this.preferences.setCategoryEnabled(code, nextEnabled);
    this.preferences.updatePreferences({ categories: { [code]: nextEnabled } }).subscribe({
      error: () => this.preferences.setCategoryEnabled(code, !nextEnabled),
    });
  }

  /** Drops the in-memory mute set. Preferences reset on their own at logout. */
  reset(): void {
    this.mutedState.set(new Set());
  }
}

function preferenceCode(category: string | null | undefined): NotificationPreferenceCategoryCode {
  switch (tabForCategory(category)) {
    case 'CHALLENGES':
      return 'DESAFIOS';
    case 'GRADES':
    case 'ALERTS':
      return 'NOTAS';
    case 'MARKET':
      return 'SUBASTAS';
    case 'CHAT':
      return 'MENSAJES';
    case 'COMMUNITY':
      return 'COMUNIDAD';
    default:
      return 'SISTEMA';
  }
}
