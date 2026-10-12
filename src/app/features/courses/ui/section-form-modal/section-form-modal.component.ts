import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericInput,
  GenericDrawer,
  GenericSwitch,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { SectionResponse } from '../../data-access/section.models';
import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';

import { TPipe } from '../../../../core/i18n';
/** Editing mode for the section form modal. */
export type SectionFormMode = 'create' | 'edit';
export type SectionEntityKind = 'section' | 'subsection';

/** Normalized value emitted by the section form on submit. */
export interface SectionFormValue {
  title: string;
  description: string;
  isVisible: boolean;
}

const TITLE_MAX_LENGTH = 200;
const DESCRIPTION_MAX_LENGTH = 1000;

/**
 * Presentational modal to create or edit a cohort section (US #2197 — T2).
 *
 * Validates the title locally (required, trimmed, up to 200 chars), keeps the
 * entered data on server errors, and blocks the submit button while a request
 * is in flight. The parent owns the API call, submitting and requestError state.
 * Focus handling (first field on open, return to opener on close) is provided by
 * the UI Kit modal.
 */
@Component({
  selector: 'app-section-form-modal',
  standalone: true,
  imports: [
    TPipe,
    OverlayFocusDirective,
    GenericButton,
    GenericCallout,
    GenericInput,
    GenericDrawer,
    GenericSwitch,
    GenericTextarea,
  ],
  template: `
    <generic-drawer
      [open]="true"
      [title]="modalTitle()"
      [subtitle]="modalSubtitle()"
      size="lg"
      [dismissable]="!submitting()"
      (closed)="cancelled.emit()"
    >
      <form class="form" (submit)="submit($event)" novalidate>
        @if (requestError()) {
          <generic-callout tone="red" [title]="errorTitle()">
            <p>{{ requestError() }}</p>
          </generic-callout>
        }

        <generic-input
          [label]="'courses.sectionForm.titulo' | t"
          [placeholder]="'courses.sectionForm.unidad1' | t"
          [error]="titleError()"
          [disabled]="submitting()"
          [(value)]="title"
        />

        <generic-textarea
          [label]="'courses.sectionForm.descripcion' | t"
          [placeholder]="'courses.sectionForm.descripcionOpcionalDeLaSeccion' | t"
          [rows]="5"
          [showCount]="true"
          [maxLength]="descriptionMaxLength"
          [error]="descriptionError()"
          [disabled]="submitting()"
          [(value)]="description"
        />

        <generic-switch
          [label]="'courses.sectionForm.visibleParaEstudiantes' | t"
          [disabled]="submitting()"
          [(checked)]="isVisible"
        />

        <div class="actions">
          <generic-button
            type="button"
            variant="ghost"
            [disabled]="submitting()"
            (click)="cancelled.emit()"
          >
            {{ 'courses.sectionForm.cancelar' | t }}
          </generic-button>
          <generic-button type="submit" variant="cyan" [disabled]="submitting()">
            {{ submitLabel() }}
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
export class SectionFormModalComponent {
  readonly mode = input<SectionFormMode>('create');
  readonly entityKind = input<SectionEntityKind>('section');
  /** Existing section to prefill the form when editing. */
  readonly section = input<SectionResponse | null>(null);
  readonly submitting = input(false);
  readonly requestError = input('');

  readonly submitted = output<SectionFormValue>();
  readonly cancelled = output<void>();

  // linkedSignal seeds from the section input (edit mode) and stays writable;
  // it only recomputes when section() changes, so user edits are never overwritten.
  readonly title = linkedSignal(() => this.section()?.title ?? '');
  readonly description = linkedSignal(() => this.section()?.description ?? '');
  readonly isVisible = linkedSignal(() => this.section()?.isVisible ?? false);
  readonly hasSubmitted = signal(false);

  protected readonly descriptionMaxLength = DESCRIPTION_MAX_LENGTH;

  readonly modalTitle = computed(() =>
    this.mode() === 'edit'
      ? this.entityKind() === 'subsection'
        ? 'Editar subsección'
        : 'Editar sección'
      : this.entityKind() === 'subsection'
        ? 'Nueva subsección'
        : 'Nueva sección',
  );

  readonly modalSubtitle = computed(() =>
    this.mode() === 'edit'
      ? 'Modificá el título, la descripción o la visibilidad.'
      : this.entityKind() === 'subsection'
        ? 'Se crea dentro de la sección seleccionada y se agrega al final.'
        : 'Se crea oculta y se agrega al final de la cohorte.',
  );

  readonly errorTitle = computed(() =>
    this.mode() === 'edit'
      ? `No se pudo guardar ${this.entityLabel()}`
      : `No se pudo crear ${this.entityLabel()}`,
  );

  readonly submitLabel = computed(() => {
    if (this.submitting()) {
      return this.mode() === 'edit' ? 'Guardando...' : 'Creando...';
    }
    if (this.mode() === 'edit') return 'Guardar cambios';
    return this.entityKind() === 'subsection' ? 'Crear subsección' : 'Crear sección';
  });

  private readonly entityLabel = computed(() =>
    this.entityKind() === 'subsection' ? 'la subsección' : 'la sección',
  );

  readonly titleError = computed(() => {
    if (!this.hasSubmitted()) return '';
    const title = this.title().trim();
    if (!title) return 'El título es obligatorio.';
    return title.length <= TITLE_MAX_LENGTH
      ? ''
      : `El título puede tener hasta ${TITLE_MAX_LENGTH} caracteres.`;
  });

  readonly descriptionError = computed(() => {
    if (!this.hasSubmitted() || this.description().length <= DESCRIPTION_MAX_LENGTH) return '';
    return `La descripción puede tener hasta ${DESCRIPTION_MAX_LENGTH} caracteres.`;
  });

  submit(event: SubmitEvent): void {
    event.preventDefault();
    this.hasSubmitted.set(true);
    if (this.titleError() || this.descriptionError()) return;

    this.submitted.emit({
      title: this.title().trim(),
      description: this.description().trim(),
      isVisible: this.isVisible(),
    });
  }
}
