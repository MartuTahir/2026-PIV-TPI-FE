import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, linkedSignal, signal } from '@angular/core';

import {
  GenericCallout,
  GenericCard,
  GenericSpinner,
  GenericSwitch,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { ApiError } from '../../../../../../core/models/problem-details.model';
import { ToastService } from '../../../../../../core/services/toast.service';
import { GitLinkSettingsService } from '../../data-access/git-link-settings.service';

/** ADMIN switch: must students link a git provider to finish onboarding? */
@Component({
  selector: 'app-git-link-settings-page',
  standalone: true,
  imports: [
    DatePipe,
    GenericCallout,
    GenericCard,
    GenericSpinner,
    GenericSwitch,
    GenericTitle,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './git-link-settings-page.component.html',
  styleUrl: './git-link-settings-page.component.css',
})
export class GitLinkSettingsPageComponent {
  private readonly service = inject(GitLinkSettingsService);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nPort);

  protected readonly settings = this.service.settingsResource();
  protected readonly saving = signal(false);
  // The switch flips its own model on click. Tracking what it shows lets a refused change be
  // undone: reloading the same stored value would not re-push an unchanged binding.
  protected readonly shown = linkedSignal(() => this.settings.value()?.gitLinkRequired ?? true);

  protected change(required: boolean): void {
    if (this.saving()) return;
    this.saving.set(true);
    this.shown.set(required);
    this.service.update(required).subscribe({
      next: () => {
        this.saving.set(false);
        this.settings.reload();
        this.toast.success(this.i18n.t('admin.gitLinkSettings.saved'));
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.shown.set(!required);
        this.settings.reload();
        const conflict = error instanceof ApiError && error.slug === 'conflict';
        this.toast.error(
          this.i18n.t(
            conflict ? 'admin.gitLinkSettings.conflict' : 'admin.gitLinkSettings.saveError',
          ),
        );
      },
    });
  }
}
