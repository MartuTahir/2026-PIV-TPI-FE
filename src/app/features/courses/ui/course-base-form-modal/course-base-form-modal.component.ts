import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericInput,
  GenericDrawer,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { CreateCourseBaseRequest } from '../../data-access/course-base.models';
import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';

@Component({
  selector: 'app-course-base-form-modal',
  standalone: true,
  imports: [
    OverlayFocusDirective,
    GenericButton,
    GenericCallout,
    GenericInput,
    GenericDrawer,
    GenericTextarea,
  ],
  template: `
    <generic-drawer
      [open]="true"
      title="Crear curso base"
      subtitle="Definí la información común para las futuras cohortes."
      size="lg"
      [dismissable]="!submitting()"
      (closed)="cancelled.emit()"
    >
      <form class="form" (submit)="submit($event)" novalidate>
        @if (requestError()) {
          <generic-callout tone="danger" title="No se pudo crear el curso">
            <p>{{ requestError() }}</p>
          </generic-callout>
        }

        <generic-input
          label="Nombre corto / Sigla (opcional)"
          placeholder="Ej: TPI-2026, PROG4"
          [error]="shortNameError()"
          [disabled]="submitting()"
          [(value)]="shortName"
        />

        <generic-input
          label="Nombre completo *"
          placeholder="Programación IV"
          [error]="nameError()"
          [disabled]="submitting()"
          [(value)]="name"
        />

        <generic-input
          label="Descripción corta (opcional)"
          placeholder="Resumen para tarjetas y listados (máx. 255 caracteres)"
          [error]="shortDescriptionError()"
          [disabled]="submitting()"
          [(value)]="shortDescription"
        />

        <generic-textarea
          label="Descripción larga / detallada (opcional)"
          placeholder="Objetivos, temario, metodología y requisitos..."
          [rows]="5"
          [showCount]="true"
          [maxLength]="4000"
          [error]="longDescriptionError()"
          [disabled]="submitting()"
          [(value)]="longDescription"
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
          <generic-button type="submit" variant="primary" [disabled]="submitting()">
            {{ submitting() ? 'Creando...' : 'Crear curso base' }}
          </generic-button>
        </div>
      </form>
    </generic-drawer>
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

  readonly shortName = signal('');
  readonly name = signal('');
  readonly shortDescription = signal('');
  readonly longDescription = signal('');
  readonly hasSubmitted = signal(false);

  readonly shortNameError = computed(() => {
    if (!this.hasSubmitted()) return '';
    const sName = this.shortName().trim();
    return sName.length <= 50 ? '' : 'El nombre corto puede tener hasta 50 caracteres.';
  });

  readonly nameError = computed(() => {
    if (!this.hasSubmitted()) return '';
    const name = this.name().trim();
    if (!name) return 'El nombre es obligatorio.';
    return name.length <= 200 ? '' : 'El nombre puede tener hasta 200 caracteres.';
  });

  readonly shortDescriptionError = computed(() => {
    if (!this.hasSubmitted()) return '';
    return this.shortDescription().length <= 255
      ? ''
      : 'La descripción corta puede tener hasta 255 caracteres.';
  });

  readonly longDescriptionError = computed(() => {
    if (!this.hasSubmitted() || this.longDescription().length <= 4000) return '';
    return 'La descripción larga puede tener hasta 4000 caracteres.';
  });

  submit(event: SubmitEvent): void {
    event.preventDefault();
    this.hasSubmitted.set(true);
    if (
      this.shortNameError() ||
      this.nameError() ||
      this.shortDescriptionError() ||
      this.longDescriptionError()
    )
      return;

    const sName = this.shortName().trim();
    const shortDesc = this.shortDescription().trim();
    const longDesc = this.longDescription().trim();

    this.submitted.emit({
      institutionId: this.institutionId(),
      ...(sName ? { shortName: sName } : {}),
      name: this.name().trim(),
      ...(shortDesc ? { shortDescription: shortDesc } : {}),
      ...(longDesc ? { longDescription: longDesc } : {}),
    });
  }
}
