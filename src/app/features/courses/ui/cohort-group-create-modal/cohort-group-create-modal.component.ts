import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';

import { GenericButton, GenericInput, GenericDrawer } from '@2026-p4-fe/ui';
import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';

import { TPipe } from '../../../../core/i18n';
/** Presentational modal that validates and emits a new cohort group name. */
@Component({
  selector: 'app-cohort-group-create-modal',
  standalone: true,
  imports: [TPipe, OverlayFocusDirective, GenericButton, GenericInput, GenericDrawer],
  template: `
    <form (submit)="onSubmit($event)">
      <generic-drawer
        [open]="true"
        [title]="'courses.groupCreate.crearGrupo' | t"
        [subtitle]="'courses.groupCreate.definiUnNombreParaOrganizar' | t"
        size="sm"
        [dismissable]="!submitting()"
        (closed)="cancelled.emit()"
      >
        <div class="form-content">
          <generic-input
            [label]="'courses.groupCreate.nombreDelGrupo' | t"
            [placeholder]="'courses.groupCreate.ejGrupoPractico1' | t"
            [value]="name()"
            [error]="validationError() || requestError()"
            [disabled]="submitting()"
            (valueChange)="name.set($event)"
          />
          <p class="field-hint">{{ 'courses.groupCreate.hasta100CaracteresElNombre' | t }}</p>
        </div>

        <div footer class="modal-actions">
          <generic-button
            type="button"
            variant="ghost"
            size="sm"
            [disabled]="submitting()"
            (click)="cancelled.emit()"
          >
            {{ 'courses.groupCreate.cancelar' | t }}
          </generic-button>
          <generic-button type="submit" variant="primary" size="sm" [disabled]="isCreateDisabled()">
            {{ submitting() ? 'Creando...' : 'Crear grupo' }}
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

  readonly name = signal('');
  readonly validationError = computed(() => {
    const value = this.name().trim();
    if (!value && this.name().length > 0) return 'Ingresá un nombre para el grupo.';
    if (value.length > 100) return 'El nombre no puede superar los 100 caracteres.';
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
