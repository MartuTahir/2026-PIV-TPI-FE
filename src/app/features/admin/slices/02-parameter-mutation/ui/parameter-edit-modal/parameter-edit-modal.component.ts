import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  input,
  linkedSignal,
  output,
  viewChild,
} from '@angular/core';
import { disabled, form, FormField, maxLength } from '@angular/forms/signals';

import { GenericButton, GenericCallout, GenericDrawer, GenericTextarea } from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../../../core/a11y/overlay-focus.directive';
import { TPipe } from '../../../../../../core/i18n/t.pipe';

import { ParameterValueComponent } from '../../../01-parameters-catalog/ui/parameter-value/parameter-value.component';
import {
  findDifficultiesBelowBase,
  hasUnsavedChanges,
  LowXpDifficulty,
} from '../../data-access/parameter-change-review';
import {
  ParameterToEdit,
  UpdateParameterPayload,
} from '../../data-access/parameter-mutation.models';
import { createParameterValueDraft } from '../../data-access/parameter-value-draft';
import { ParameterConfirmDialogComponent } from '../parameter-confirm-dialog/parameter-confirm-dialog.component';
import { ParameterValueEditorComponent } from '../parameter-value-editor/parameter-value-editor.component';

/**
 * Longest reason the panel accepts. It is a limit of this form only: the reason is optional
 * and stored as `TEXT` in the backend, with no maximum.
 */
const REASON_MAX_LENGTH = 500;

/** Values of the form: the reason is its only text field, so it is the only signal form. */
interface ReasonFormModel {
  reason: string;
}

/**
 * The question the panel is asking the admin; `null` when it is not asking anything.
 * `then` is what the admin wanted to do when the discard question came up (open another
 * parameter); without it, discarding just closes the panel.
 */
type PendingDialog =
  | { readonly kind: 'low-xp'; readonly items: readonly LowXpDifficulty[] }
  | { readonly kind: 'discard'; readonly then?: () => void };

/**
 * Edit form for a single global parameter (HU01 CA1/CA2/CA4, Slice 2).
 *
 * Shows the current parameter value formatted nicely with Spanish labels and units
 * and friendly form controls (select/number/grid inputs) for editing the new value.
 * The admin never sees or types JSON: the draft is kept as a typed value (number,
 * text or flat object of numbers) and goes to the backend exactly as such.
 * The controls are `ParameterValueEditorComponent`; this form adds the reason, the
 * questions before saving or leaving, and the drawer.
 */
@Component({
  selector: 'app-parameter-edit-modal',
  standalone: true,
  imports: [
    FormField,
    GenericButton,
    GenericCallout,
    GenericDrawer,
    GenericTextarea,
    OverlayFocusDirective,
    ParameterConfirmDialogComponent,
    ParameterValueComponent,
    ParameterValueEditorComponent,
    TPipe,
  ],
  template: `
    <!-- The page renders this component only while a parameter is open, so the drawer stays open. -->
    <generic-drawer
      [open]="true"
      side="right"
      size="lg"
      [title]="'admin.backoffice.parameters.edit.title' | t"
      [subtitle]="parameter().key"
      [closeLabel]="'admin.backoffice.parameters.edit.close' | t"
      (closed)="onDismiss()"
    >
      <form class="form" (submit)="submit($event)" novalidate>
        <!-- While a question is open, the fields are inert: the admin answers it first. -->
        <div class="form-body" [attr.inert]="dialog() ? '' : null">
          @if (requestError()) {
            <generic-callout tone="danger" title="No se pudo modificar el parámetro">
              <p>{{ requestError() }}</p>
            </generic-callout>
          }

          <generic-callout tone="warning" title="Este cambio no es retroactivo">
            <p>
              La modificación entrará en vigencia a partir de su guardado y no afectará registros
              históricos.
            </p>
          </generic-callout>

          <!-- Current parameter value presentation -->
          <div class="current-value-section">
            <span class="section-label">Valor vigente actual (v{{ parameter().version }})</span>
            <div class="current-value-card">
              <app-parameter-value [value]="parameter().value" [parameterKey]="parameter().key" />
            </div>
          </div>

          <!-- Visual editor for new value -->
          <div class="visual-editor-section">
            <span class="section-label">Nuevo valor a aplicar</span>
            <app-parameter-value-editor [draft]="valueDraft" [locked]="isLocked()" />
          </div>

          <!-- Reason of the change -->
          <generic-textarea
            label="Motivo del cambio"
            [hint]="reasonHint"
            placeholder="Explicá por qué se modifica este parámetro"
            [rows]="2"
            [error]="reasonError()"
            [formField]="reasonForm.reason"
          />
        </div>

        @if (dialog(); as pending) {
          @if (pending.kind === 'low-xp') {
            <app-parameter-confirm-dialog
              title="XP menor que otras dificultades"
              confirmLabel="Confirmar y guardar"
              cancelLabel="Revisar el valor"
              (confirmed)="acceptLowXp()"
              (cancelled)="dismissDialog()"
            >
              @for (line of lowXpLines(); track line) {
                <p>{{ line }}</p>
              }
              <p>
                Una dificultad nueva suele otorgar más XP que las existentes. ¿Confirmás que el
                valor es correcto?
              </p>
            </app-parameter-confirm-dialog>
          } @else {
            <app-parameter-confirm-dialog
              title="Hay cambios sin guardar"
              confirmLabel="Salir sin guardar"
              cancelLabel="Seguir editando"
              confirmVariant="danger"
              (confirmed)="discardChanges()"
              (cancelled)="dismissDialog()"
            >
              <p>{{ discardMessage() }}</p>
            </app-parameter-confirm-dialog>
          }
        }

        <div class="actions">
          <generic-button
            type="button"
            variant="ghost"
            [disabled]="isLocked()"
            (click)="requestClose()"
          >
            Cancelar
          </generic-button>
          <generic-button type="submit" variant="primary" [disabled]="!canSubmit()">
            {{ submitting() ? 'Guardando...' : 'Guardar cambio' }}
          </generic-button>
        </div>
      </form>
    </generic-drawer>
  `,
  styles: `
    /* The actions stay in place; only the form body scrolls when the drawer is short. */
    .form {
      display: flex;
      flex: 1;
      flex-direction: column;
      min-height: 0;
      font-family: var(--font-arcade), sans-serif;
    }

    /* Locked while a question is open: it reads as paused, not as editable. */
    .form-body[inert] {
      opacity: 0.55;
    }

    .form-body {
      display: grid;
      flex: 1;
      gap: 0.9rem;
      min-height: 0;
      /* The drawer body already pads the sides; this only keeps the focus rings from being cut. */
      padding: 0.25rem;
      overflow-y: auto;
      align-content: start;
    }

    .form p {
      margin: 0;
    }

    .current-value-section,
    .visual-editor-section {
      display: flex;
      flex-direction: column;
      gap: 0.4rem;
    }

    .section-label {
      font-size: 0.75rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: var(--text-muted);
      font-family: var(--font-arcade), sans-serif;
      user-select: text;
    }

    .current-value-card {
      padding: 0.65rem 0.85rem;
      background: var(--bg-surface-alt);
      border: 1px solid var(--border-subtle);
      border-radius: var(--radius-control, 4px);
      user-select: text;
    }

    .actions {
      display: flex;
      justify-content: flex-end;
      flex: none;
      gap: 0.75rem;
      padding-top: 0.75rem;
      border-top: 1px solid var(--tpi-border);
    }

    @media (max-width: 32rem) {
      .actions {
        flex-direction: column-reverse;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ParameterEditModalComponent {
  /** Parameter currently shown for editing. */
  readonly parameter = input.required<ParameterToEdit>();
  /** True while the (future) PUT request is in flight. */
  readonly submitting = input(false);
  /** Error message from the last failed submit attempt, if any. */
  readonly requestError = input('');

  /** Emits the new value and reason once both pass client-side validation. */
  readonly confirmed = output<UpdateParameterPayload>();
  /** Emits when the admin cancels or dismisses the modal. */
  readonly cancelled = output<void>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly drawer = viewChild.required(GenericDrawer);
  private readonly injector = inject(Injector);

  // The form state is linked to the parameter: when the container reuses this
  // instance for another parameter, the value is preloaded again and the
  // reason and submit attempt start over instead of leaking from the last one.
  /** Values of the signal form; they start over with each parameter. */
  private readonly reasonModel = linkedSignal<ParameterToEdit, ReasonFormModel>({
    source: this.parameter,
    computation: () => ({ reason: '' }),
  });
  /**
   * Signal form of the change. The reason is optional; if provided it is capped at `REASON_MAX_LENGTH`.
   * `formField` carries the rules to the textarea (length limit and disabled state).
   */
  readonly reasonForm = form(this.reasonModel, path => {
    disabled(path.reason, () => this.isLocked());
    maxLength(path.reason, REASON_MAX_LENGTH);
  });
  /** Reason for the change, as typed. */
  readonly reason = computed(() => this.reasonModel().reason);
  /** Becomes true after the first submit attempt, so errors only show then. */
  readonly hasSubmitted = linkedSignal({ source: this.parameter, computation: () => false });
  /** Question the panel is asking the admin; it starts over with each parameter. */
  readonly dialog = linkedSignal<ParameterToEdit, PendingDialog | null>({
    source: this.parameter,
    computation: () => null,
  });

  /** Editing state of the new value (`ParameterValueDraft`); it starts over with each parameter. */
  readonly valueDraft = createParameterValueDraft(this.parameter, this.hasSubmitted);
  /**
   * New value being edited, preloaded with the current one. A blank number field
   * is `undefined`, so it is reported as missing instead of being sent as `""`.
   */
  readonly draftValue = this.valueDraft.draftValue;

  /** Shown under the reason field explaining it is optional. */
  readonly reasonHint = 'Opcional.';

  /** Fields and buttons are locked while saving or while a question is open in the panel. */
  readonly isLocked = computed(() => this.submitting() || this.dialog() !== null);

  readonly canSubmit = computed(() => {
    if (this.isLocked()) return false;
    if (!this.hasUnsavedWork()) return false;
    if (!this.isReasonValid()) return false;
    return this.valueDraft.hasValidLevelCount();
  });

  readonly reasonError = computed(() => {
    const kinds = this.reasonForm
      .reason()
      .errors()
      .map(error => error.kind);
    if (kinds.includes('maxLength')) {
      return `El motivo no puede superar los ${REASON_MAX_LENGTH} caracteres.`;
    }
    return '';
  });

  /** Whether the reason is within allowed limits (optional, max length). */
  private readonly isReasonValid = computed(() => this.reason().length <= REASON_MAX_LENGTH);

  /** Closing the panel now would lose a changed value or a reason already typed. */
  private readonly hasUnsavedWork = computed(() =>
    hasUnsavedChanges(this.parameter().value, this.valueDraft.finalValue(), this.reason()),
  );

  /** One sentence per added difficulty, naming every base difficulty that grants more XP. */
  readonly lowXpLines = computed(() => {
    const pending = this.dialog();
    if (pending?.kind !== 'low-xp') return [];
    const draft = this.valueDraft;
    const name = (key: string): string => draft.labelOf(key);
    const amount = (xp: number): string =>
      `${draft.prefixLabel()}${xp} ${draft.unitLabel()}`.trim();
    return pending.items.map(item => {
      const bases = item.lowerThan.map(base => `“${name(base.key)}” (${amount(base.xp)})`);
      return `“${name(item.key)}” otorga ${amount(item.xp)}, menos que ${joinNames(bases)}.`;
    });
  });

  /** What closing the panel would lose, and what the admin still has to do to keep it. */
  readonly discardMessage = computed(
    () =>
      'Si salís ahora, se perderán los cambios. Para guardarlos, volvé al formulario y presioná “Guardar cambio”.',
  );

  submit(event: SubmitEvent): void {
    event.preventDefault();
    // Enter can submit again before the disabled button reaches the DOM.
    if (this.isLocked()) return;
    this.hasSubmitted.set(true);
    if (this.valueDraft.valueError() || this.valueDraft.extrasError() || this.reasonError()) return;

    // The backend accepts a custom difficulty below the lowest base one, so the admin decides.
    const belowBase = findDifficultiesBelowBase(
      this.parameter().key,
      this.parameter().value,
      this.valueDraft.finalValue(),
    );
    if (belowBase.length > 0) {
      this.dialog.set({ kind: 'low-xp', items: belowBase });
      return;
    }
    this.emitConfirmed();
  }

  /** Closes the panel, or asks first when that would lose changes that were not saved. */
  requestClose(): void {
    if (this.isLocked()) return;
    if (this.hasUnsavedWork()) {
      this.dialog.set({ kind: 'discard' });
      return;
    }
    this.cancelled.emit();
  }

  /** The admin accepted the XP below the lowest difficulty: the change goes ahead. */
  acceptLowXp(): void {
    this.dialog.set(null);
    this.emitConfirmed();
  }

  /**
   * Lets the parent leave this parameter (open another one, or the history) without losing
   * work silently: with changes that were not saved it asks first, and `next` only runs if
   * the admin agrees to discard them.
   *
   * @param next What the admin wanted to do.
   */
  requestLeave(next: () => void): void {
    // A change is being sent: nothing can be left until it ends.
    if (this.submitting()) return;
    // Another question is already open (the discard one, or the low-XP one), or there are
    // changes that were not saved. Either way leaving would lose them, so the click becomes
    // what the admin wants once they agree to discard; it is never ignored without a word.
    if (this.dialog() !== null || this.hasUnsavedWork()) {
      this.dialog.set({ kind: 'discard', then: next });
      return;
    }
    next();
  }

  /** The admin gave up the changes: it runs what they wanted to do, or closes the panel. */
  discardChanges(): void {
    const pending = this.dialog();
    this.dialog.set(null);
    if (pending?.kind === 'discard' && pending.then) {
      pending.then();
      return;
    }
    this.cancelled.emit();
  }

  /**
   * Back to editing: the form keeps everything the admin did. The focus goes to the value that
   * raised the question, or to the reason when the question was about leaving.
   */
  dismissDialog(): void {
    const pending = this.dialog();
    this.dialog.set(null);
    const flaggedKey = pending?.kind === 'low-xp' ? pending.items[0]?.key : undefined;
    afterNextRender(
      () =>
        (
          this.valueFieldOf(flaggedKey) ??
          this.host.nativeElement.querySelector<HTMLTextAreaElement>('textarea')
        )?.focus(),
      { injector: this.injector },
    );
  }

  /** The number field of an option, whether it was just added or was already saved. */
  private valueFieldOf(key: string | undefined): HTMLInputElement | null {
    if (!key) return null;
    const root = this.host.nativeElement;
    const added = this.valueDraft.extraRows().findIndex(row => row.key === key);
    if (added >= 0) {
      return (
        root.querySelectorAll<HTMLInputElement>('.extra-row input[type="number"]')[added] ?? null
      );
    }
    return (
      Array.from(root.querySelectorAll<HTMLInputElement>('.object-fields-grid input')).find(
        input => input.id === `field-${key}`,
      ) ?? null
    );
  }

  /**
   * The drawer closes itself on Esc, on its X and on the backdrop. It is opened again at once,
   * before it is drawn, so the panel decides as with Cancelar: Esc answers the open question as
   * "go back", and the panel only closes when no question is open and nothing would be lost.
   */
  protected onDismiss(): void {
    this.drawer().open.set(true);
    if (this.dialog()) {
      this.dismissDialog();
      return;
    }
    this.requestClose();
  }

  private emitConfirmed(): void {
    this.confirmed.emit({
      value: this.valueDraft.finalValue(),
      reason: this.reason().trim(),
    });
  }
}

/** Joins names the Spanish way: "A", "A y B", "A, B y C". */
function joinNames(names: readonly string[]): string {
  if (names.length <= 1) {
    return names.join('');
  }
  return `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}`;
}
