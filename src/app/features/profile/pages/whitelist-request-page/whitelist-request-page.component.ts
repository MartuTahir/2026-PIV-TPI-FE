import { Location } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';

import {
  GenericButton,
  GenericCard,
  GenericInput,
  GenericModal,
  GenericTextarea,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { ApiError } from '../../../../core/models/problem-details.model';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { ProfileService } from '../../data-access/profile.service';

@Component({
  selector: 'app-whitelist-request-page',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    GenericCard,
    GenericButton,
    GenericInput,
    GenericTextarea,
    GenericTitle,
    GenericModal,
    OverlayFocusDirective,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './whitelist-request-page.component.html',
  styleUrl: './whitelist-request-page.component.css',
})
export class WhitelistRequestPageComponent {
  private readonly fb = inject(FormBuilder);
  private readonly profileService = inject(ProfileService);
  private readonly location = inject(Location);
  private readonly i18n = inject(I18nPort);

  protected readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    reason: ['', Validators.required],
  });

  protected readonly loading = signal(false);
  protected readonly noticeTitle = signal('');
  protected readonly noticeMessage = signal<string | null>(null);
  private leaveAfterNotice = false;

  protected submit(): void {
    if (this.form.invalid || this.loading()) {
      this.form.markAllAsTouched();
      return;
    }
    this.loading.set(true);
    this.profileService.createWhitelistRequest(this.form.getRawValue()).subscribe({
      next: () => {
        this.loading.set(false);
        this.openNotice(
          this.i18n.t('profile.whitelistRequest.sentTitle'),
          this.i18n.t('profile.whitelistRequest.sent'),
          true,
        );
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.openNotice(
          this.i18n.t('profile.whitelistRequest.errorTitle'),
          this.requestError(error),
          false,
        );
      },
    });
  }

  /** Leaves the form without sending it, back to where the user came from. */
  protected cancel(): void {
    this.location.back();
  }

  protected onNoticeOpen(open: boolean): void {
    if (!open) this.closeNotice();
  }

  protected closeNotice(): void {
    if (this.noticeMessage() === null) return;
    const leave = this.leaveAfterNotice;
    this.leaveAfterNotice = false;
    this.noticeMessage.set(null);
    if (leave) this.location.back();
  }

  private openNotice(title: string, message: string, leave: boolean): void {
    this.noticeTitle.set(title);
    this.noticeMessage.set(message);
    this.leaveAfterNotice = leave;
  }

  private requestError(error: unknown): string {
    const slug = error instanceof ApiError ? error.slug : null;
    if (slug === 'validation') return this.i18n.t('profile.whitelistRequest.errors.validation');
    if (slug === 'access-denied')
      return this.i18n.t('profile.whitelistRequest.errors.accessDenied');
    if (slug === 'duplicate-email') return this.i18n.t('profile.whitelistRequest.errors.duplicate');
    if (slug === 'already-registered') {
      return this.i18n.t('profile.whitelistRequest.errors.alreadyRegistered');
    }
    if (slug === 'already-registered-other-role' && error instanceof ApiError) {
      const role = error.problem.currentRole ?? '';
      const roleName = role ? this.i18n.t(`navbar.roles.${role}`) : '';
      return this.i18n.t('profile.whitelistRequest.errors.alreadyRegisteredOtherRole', {
        role: roleName,
      });
    }
    if (slug === 'email-not-whitelisted') {
      return this.i18n.t('profile.whitelistRequest.errors.institutional');
    }
    return this.i18n.t('profile.whitelistRequest.errors.generic');
  }
}
