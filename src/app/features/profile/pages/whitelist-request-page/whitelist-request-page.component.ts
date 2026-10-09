import { Location } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';

import {
  GenericButton,
  GenericCard,
  GenericInput,
  GenericTextarea,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { ApiError } from '../../../../core/models/problem-details.model';
import { I18nPort } from '../../../../core/i18n';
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
  protected readonly errorMessage = signal<string | null>(null);

  protected submit(): void {
    if (this.form.invalid || this.loading()) {
      this.form.markAllAsTouched();
      return;
    }
    this.loading.set(true);
    this.errorMessage.set(null);
    this.profileService.createWhitelistRequest(this.form.getRawValue()).subscribe({
      next: () => {
        this.loading.set(false);
        this.location.back();
      },
      error: (error: unknown) => {
        this.loading.set(false);
        const problemType = error instanceof ApiError ? error.problem.type.split('/').pop() : null;
        this.errorMessage.set(
          problemType === 'validation'
            ? this.i18n.t('profile.whitelistRequest.errors.validation')
            : problemType === 'access-denied'
              ? this.i18n.t('profile.whitelistRequest.errors.accessDenied')
              : this.i18n.t('profile.whitelistRequest.errors.generic'),
        );
      },
    });
  }
}
