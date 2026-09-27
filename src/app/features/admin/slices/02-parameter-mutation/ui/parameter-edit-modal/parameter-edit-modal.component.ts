import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericIcon,
  GenericSpinner,
} from '@2026-p4-fe/ui';
import { GlobalParameter } from '../../../01-parameters-catalog/data-access/global-parameter.model';
import { AuthService } from '../../../../../../core/auth/auth.service';

@Component({
  selector: 'app-parameter-edit-modal',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    GenericCard,
    GenericButton,
    GenericBadge,
    GenericCallout,
    GenericIcon,
    GenericSpinner,
  ],
  templateUrl: './parameter-edit-modal.component.html',
  styleUrl: './parameter-edit-modal.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ParameterEditModalComponent {
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AuthService);

  readonly parameter = input<GlobalParameter | null>(null);
  readonly isOpen = input<boolean>(false);

  readonly saved = output<GlobalParameter>();
  readonly closed = output<void>();

  readonly newValue = signal<string>('');
  readonly reason = signal<string>('');
  readonly loading = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);
  readonly idempotencyKey = signal<string>(crypto.randomUUID());

  readonly isReasonValid = computed(() => this.reason().trim().length >= 10);
  readonly isValueValid = computed(() => this.newValue().trim().length > 0);
  readonly canSubmit = computed(
    () => this.isReasonValid() && this.isValueValid() && !this.loading(),
  );

  initForm(param: GlobalParameter): void {
    if (param.value === null || param.value === undefined) {
      this.newValue.set('');
    } else if (typeof param.value === 'object') {
      this.newValue.set(JSON.stringify(param.value, null, 2));
    } else if (typeof param.value === 'string') {
      this.newValue.set(param.value);
    } else {
      this.newValue.set(JSON.stringify(param.value));
    }
    this.reason.set('');
    this.errorMessage.set(null);
    this.idempotencyKey.set(crypto.randomUUID());
  }

  closeModal(): void {
    this.closed.emit();
  }

  submitChange(): void {
    const param = this.parameter();
    if (!param || !this.canSubmit()) {
      return;
    }

    this.loading.set(true);
    this.errorMessage.set(null);

    const rawValue = this.newValue().trim();
    let parsedValue: unknown = rawValue;
    if (rawValue.startsWith('{') || rawValue.startsWith('[')) {
      try {
        parsedValue = JSON.parse(rawValue);
      } catch {
        this.errorMessage.set('El formato JSON del valor es inválido');
        this.loading.set(false);
        return;
      }
    } else if (!isNaN(Number(rawValue)) && rawValue !== '') {
      parsedValue = Number(rawValue);
    }

    const payload = {
      value: parsedValue,
      reason: this.reason().trim(),
    };

    const headers = new HttpHeaders({
      'Content-Type': 'application/json',
      'Idempotency-Key': this.idempotencyKey(),
      'X-User-Id': this.authService.currentUser()?.email ?? 'admin-001',
    });

    this.http
      .put<GlobalParameter>(`/api/administration/parameters/${param.key}`, payload, { headers })
      .subscribe({
        next: updated => {
          this.loading.set(false);
          this.saved.emit(updated);
          this.closeModal();
        },
        error: (err: unknown) => {
          this.loading.set(false);
          const httpErr = err as { error?: { message?: string; error?: string } };
          const backendMessage =
            httpErr.error?.message ?? httpErr.error?.error ?? 'Error al actualizar el parámetro';
          this.errorMessage.set(backendMessage);
        },
      });
  }
}
