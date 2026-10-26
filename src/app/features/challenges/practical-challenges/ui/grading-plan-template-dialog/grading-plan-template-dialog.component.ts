import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  linkedSignal,
  model,
  output,
} from '@angular/core';

import { GenericButton, GenericCallout, GenericInput, GenericModal } from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../../core/a11y/overlay-focus.directive';
import { TPipe } from '../../../../../core/i18n';

import {
  PLAN_TEMPLATE_NAME_MAX_LENGTH,
  normalizedTemplateName,
} from '../../data-access/grading-plan-templates.models';

/**
 * "Guardar como plantilla": asks for the name under which the plan being edited is stored as the
 * professor's own template. It asks for a value and waits for the server, so it is a small modal
 * that cannot be dismissed while the request runs. A name the professor already uses is said
 * before sending, and the main button then names what it does: replace that template.
 */
@Component({
  selector: 'app-grading-plan-template-dialog',
  imports: [
    GenericButton,
    GenericCallout,
    GenericInput,
    GenericModal,
    OverlayFocusDirective,
    TPipe,
  ],
  template: `
    <generic-modal
      size="sm"
      [open]="open()"
      [dismissable]="!busy()"
      [title]="'rubricAuthoring.gradingPlan.templates.dialog.title' | t"
      [closeLabel]="'common.actions.close' | t"
      (closed)="closed.emit()"
    >
      <div class="dialog">
        <p class="description">
          {{ 'rubricAuthoring.gradingPlan.templates.dialog.description' | t }}
        </p>
        <generic-input
          autocomplete="off"
          [label]="'rubricAuthoring.gradingPlan.templates.dialog.name' | t"
          [required]="true"
          [maxlength]="maxLength"
          [disabled]="busy()"
          [error]="nameError() ? (nameError() | t: { language: clashLanguage() ?? '' }) : ''"
          [(value)]="name"
        />
        @if (capReached()) {
          <generic-callout tone="warning" density="compact">
            <p>{{ 'rubricAuthoring.gradingPlan.templates.dialog.capReached' | t }}</p>
          </generic-callout>
        }
        @if (overwriting()) {
          <generic-callout tone="warning" density="compact">
            <p>{{ 'rubricAuthoring.gradingPlan.templates.dialog.overwrite' | t }}</p>
          </generic-callout>
        }
        @if (failure(); as key) {
          <generic-callout tone="danger" density="compact">
            <p>{{ key | t }}</p>
          </generic-callout>
        }
      </div>
      <div footer class="footer">
        <generic-button variant="ghost" [disabled]="busy()" (click)="closed.emit()">
          {{ 'common.actions.cancel' | t }}
        </generic-button>
        <generic-button
          [variant]="overwriting() ? 'danger' : 'primary'"
          [disabled]="busy() || blocked()"
          (click)="submit()"
        >
          {{ confirmLabel() | t }}
        </generic-button>
      </div>
    </generic-modal>
  `,
  styleUrl: './grading-plan-template-dialog.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GradingPlanTemplateDialogComponent {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  readonly open = input(false);
  /** A save is in flight: the dialog cannot be closed and nothing can be sent again. */
  readonly busy = input(false);
  /** The name is one the professor already uses, so sending replaces that template. */
  readonly overwriting = input(false);
  /** i18n key of the sentence that explains why the last save failed. */
  readonly failure = input<string | null>(null);
  /** Language of another template that already uses the typed name; null when none does. */
  readonly clashLanguage = input<string | null>(null);
  /** The professor has the most templates there can be and this name would add one more. */
  readonly capReached = input(false);
  /** What the professor typed. The parent keeps it, so it survives a failed save. */
  readonly name = model('');

  /** The name to store (trimmed), once it passes the checks. */
  readonly save = output<string>();
  readonly closed = output<void>();

  protected readonly maxLength = PLAN_TEMPLATE_NAME_MAX_LENGTH;

  /** The error appears on the first try to send, never while the professor is still typing. */
  private readonly attempted = linkedSignal<boolean, boolean>({
    source: this.open,
    computation: () => false,
  });

  /** A name that cannot be sent: used in another language, or no room for a new template. */
  protected readonly blocked = computed(() => this.clashLanguage() !== null || this.capReached());

  protected readonly nameError = computed(() => {
    if (this.clashLanguage() !== null) {
      return 'rubricAuthoring.gradingPlan.templates.dialog.clash';
    }
    const length = normalizedTemplateName(this.name()).length;
    if (!this.attempted() && length <= this.maxLength) return '';
    if (length === 0) return 'rubricAuthoring.gradingPlan.templates.dialog.required';
    return length > this.maxLength ? 'rubricAuthoring.gradingPlan.templates.dialog.tooLong' : '';
  });

  protected readonly confirmLabel = computed(() => {
    if (this.busy()) return 'common.actions.saving';
    return this.overwriting()
      ? 'rubricAuthoring.gradingPlan.templates.dialog.replace'
      : 'rubricAuthoring.gradingPlan.templates.dialog.save';
  });

  protected submit(): void {
    if (this.busy()) return;
    this.attempted.set(true);
    if (this.blocked()) {
      this.focusInvalidField();
      return;
    }
    const name = normalizedTemplateName(this.name());
    if (name.length === 0 || name.length > this.maxLength) {
      this.focusInvalidField();
      return;
    }
    this.save.emit(name);
  }

  /** The button holds the focus: hand it to the field the message is about. */
  private focusInvalidField(): void {
    afterNextRender(
      () => {
        const field = this.host.nativeElement;
        (
          field.querySelector<HTMLInputElement>('input[aria-invalid="true"]') ??
          field.querySelector<HTMLInputElement>('input')
        )?.focus();
      },
      { injector: this.injector },
    );
  }
}
