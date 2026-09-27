import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericInput,
  GenericModal,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { CreateCourseBaseRequest } from '../../data-access/course-base.models';

@Component({
  selector: 'app-course-base-form-modal',
  standalone: true,
  imports: [GenericButton, GenericCallout, GenericInput, GenericModal, GenericTextarea],
  template: `
    <generic-modal
      [open]="true"
      title="Crear curso base"
      subtitle="Definí la información común para las futuras cohortes."
      tone="cyan"
      size="lg"
      [dismissable]="!submitting()"
      (closed)="cancelled.emit()"
    >
      <form class="form" (submit)="submit($event)" novalidate>
        @if (requestError()) {
          <generic-callout tone="red" title="No se pudo crear el curso">
            <p>{{ requestError() }}</p>
          </generic-callout>
        }

        <generic-input
          label="Nombre"
          placeholder="Programación IV"
          [error]="nameError()"
          [disabled]="submitting()"
          [(value)]="name"
        />

        <generic-textarea
          label="Descripción"
          placeholder="Descripción opcional del curso base"
          [rows]="5"
          [showCount]="true"
          [maxLength]="1000"
          [error]="descriptionError()"
          [disabled]="submitting()"
          [(value)]="description"
        />

        <div class="actions">
          <generic-button
            type="button"
            variant="ghost"
            [disabled]="submitting()"
            (click)="cancelled.emit()"
          >
            Cancelar
          </generic-button>
          <generic-button type="submit" variant="cyan" [disabled]="submitting()">
            {{ submitting() ? 'Creando...' : 'Crear curso base' }}
          </generic-button>
        </div>
      </form>
    </generic-modal>
  `,
  styles: `
    .form {
      display: grid;
      gap: 1rem;
    }

    .form p {
      margin: 0;
    }

    .actions {
      display: flex;
      justify-content: flex-end;
      gap: 0.75rem;
      padding-top: 0.5rem;
    }

    @media (max-width: 32rem) {
      .actions {
        flex-direction: column-reverse;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CourseBaseFormModalComponent {
  readonly institutionId = input.required<string>();
  readonly submitting = input(false);
  readonly requestError = input('');
  readonly submitted = output<CreateCourseBaseRequest>();
  readonly cancelled = output<void>();

  readonly name = signal('');
  readonly description = signal('');
  readonly hasSubmitted = signal(false);

  readonly nameError = computed(() => {
    if (!this.hasSubmitted()) return '';
    const name = this.name().trim();
    if (!name) return 'El nombre es obligatorio.';
    return name.length <= 200 ? '' : 'El nombre puede tener hasta 200 caracteres.';
  });

  readonly descriptionError = computed(() => {
    if (!this.hasSubmitted() || this.description().length <= 1000) return '';
    return 'La descripción puede tener hasta 1000 caracteres.';
  });

  submit(event: SubmitEvent): void {
    event.preventDefault();
    this.hasSubmitted.set(true);
    if (this.nameError() || this.descriptionError()) return;

    const description = this.description().trim();
    this.submitted.emit({
      institutionId: this.institutionId(),
      name: this.name().trim(),
      ...(description ? { description } : {}),
    });
  }
}
