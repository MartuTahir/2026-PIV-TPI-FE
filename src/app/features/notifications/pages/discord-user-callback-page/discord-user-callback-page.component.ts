import { ChangeDetectionStrategy, Component, inject, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';

import { GenericSpinner } from '@2026-p4-fe/ui';

import { userErrorMessage } from '../../../../core/http/user-error-message';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { ToastService } from '../../../../core/services/toast.service';
import { PersonalPreferencesService } from '../../data-access/services/personal-preferences.service';

/**
 * Handles the redirect return from Discord personal OAuth2 (scope=identify).
 * Confirms code and state with backend, notifies user, and navigates back to channel settings.
 */
@Component({
  selector: 'app-discord-user-callback-page',
  standalone: true,
  imports: [GenericSpinner, TPipe],
  template: `
    <div class="callback-card" role="status" aria-live="polite">
      <generic-spinner size="lg" />
      <p class="working">
        {{ 'notifications.personalPreferences.discord.callbackConfirming' | t }}
      </p>
    </div>
  `,
  styles: [
    `
      :host {
        display: flex;
        justify-content: center;
        align-items: center;
        min-height: 50vh;
        padding: 2rem 1rem;
      }
      .callback-card {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 1.5rem;
        text-align: center;
      }
      .working {
        margin: 0;
        color: var(--tpi-text-secondary);
        font-size: var(--fs-lead);
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DiscordUserCallbackPageComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly preferencesService = inject(PersonalPreferencesService);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nPort);

  ngOnInit(): void {
    const params = this.route.snapshot.queryParamMap;
    const error = params.get('error');
    const code = params.get('code');
    const state = params.get('state');

    if (error) {
      this.toast.error(this.i18n.t('notifications.personalPreferences.discord.callbackCancelled'));
      void this.navigateBack();
      return;
    }

    if (!code || !state) {
      this.toast.error(this.i18n.t('notifications.personalPreferences.discord.callbackInvalid'));
      void this.navigateBack();
      return;
    }

    this.preferencesService.confirmDiscordOAuth({ state, code }).subscribe({
      next: () => {
        this.toast.success(this.i18n.t('notifications.personalPreferences.discordLinked'));
        void this.navigateBack();
      },
      error: (err: unknown) => {
        // What failed is the confirmation, not opening Discord: an expired link says so by its code.
        this.toast.error(
          userErrorMessage(
            err,
            this.i18n,
            this.i18n.t('notifications.personalPreferences.discord.confirmFailed'),
          ),
        );
        void this.navigateBack();
      },
    });
  }

  private navigateBack(): Promise<boolean> {
    return this.router.navigate(['/notifications'], { queryParams: { tab: 'channels' } });
  }
}
