import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import { GenericButton, GenericInput, GenericDrawer } from '@2026-p4-fe/ui';
import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../core/i18n';

/** Presentational modal that validates and emits a new cohort group name. */
@Component({
  selector: 'app-cohort-group-create-modal',
  standalone: true,
  imports: [OverlayFocusDirective, GenericButton, GenericInput, GenericDrawer, TPipe],
  template: `
    <form (submit)="onSubmit($event)">
      <generic-drawer
        [open]="true"
        [title]="'courses.groups.create' | t"
        [subtitle]="'courses.groupCreate.subtitle' | t"
        size="sm"
        [dismissable]="!submitting()"
        (closed)="cancelled.emit()"
      >
        <div class="form-content">
          <generic-input
            [label]="'courses.groupCreate.name' | t"
            [placeholder]="'courses.groupCreate.namePlaceholder' | t"
            [value]="name()"
            [error]="validationError() || requestError()"
            [disabled]="submitting()"
            (valueChange)="name.set($event)"
          />
          <p class="field-hint">{{ 'courses.groupCreate.hint' | t }}</p>
        </div>

        <div footer class="modal-actions">
          <generic-button
            type="button"
            variant="ghost"
            size="sm"
            [disabled]="submitting()"
            (click)="cancelled.emit()"
          >
            {{ 'courses.common.cancel' | t }}
          </generic-button>
          <generic-button type="submit" variant="primary" size="sm" [disabled]="isCreateDisabled()">
            {{ (submitting() ? 'courses.groupCreate.creating' : 'courses.groups.create') | t }}
          </generic-button>
        </div>
      </generic-drawer>
    </form>
  `,
  styles: `
    .form-content {
      display: grid;
      gap: 0.5rem;
      min-width: 0;
    }

    .field-hint {
      margin: 0;
      color: var(--tpi-text-secondary);
      font-size: 0.8rem;
    }

    .modal-actions {
      display: flex;
      justify-content: flex-end;
      gap: 0.75rem;
      width: 100%;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortGroupCreateModalComponent {
  readonly submitting = input(false);
  readonly requestError = input('');
  readonly created = output<string>();
  readonly cancelled = output<void>();

  private readonly i18n = inject(I18nPort);

  readonly name = signal('');
  readonly validationError = computed(() => {
    this.i18n.lang();
    const value = this.name().trim();
    if (!value && this.name().length > 0) return this.i18n.t('courses.groupCreate.nameRequired');
    if (value.length > 100) return this.i18n.t('courses.groupCreate.nameLength');
    return '';
  });
  readonly isCreateDisabled = computed(
    () => this.submitting() || !this.name().trim() || Boolean(this.validationError()),
  );

  onSubmit(event: SubmitEvent): void {
    event.preventDefault();
    this.submit();
  }

  submit(): void {
    const name = this.name().trim();
    if (!name || this.isCreateDisabled()) return;
    this.created.emit(name);
  }
}
