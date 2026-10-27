import {
  ChangeDetectionStrategy,
  afterNextRender,
  Component,
  ElementRef,
  Injector,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  output,
} from '@angular/core';
import {
  disabled,
  form,
  FormField,
  maxLength,
  required,
  submit,
  validate,
} from '@angular/forms/signals';

import { GenericButton, GenericInput, GenericTextarea } from '@2026-p4-fe/ui';

import { errorOf, focusFirstInvalid, requiredText } from '../../../../../../core/forms';
import { I18nPort, TPipe } from '../../../../../../core/i18n';

import { normalizeCourseBudgetUsd } from '../../data-access/course-budget-edit';

/** Inline, presentational editor. Its owner reviews the current version and sends the command. */
@Component({
  selector: 'app-course-budget-editor',
  imports: [FormField, GenericButton, GenericInput, GenericTextarea, TPipe],
  template: `
    <form class="funds-form" (submit)="review($event)" novalidate>
      <p class="summary-line">{{ 'common.forms.requiredLegend' | t }}</p>
      <generic-input
        [label]="'admin.aiConsumption.credits.budget.newTotal' | t"
        [hint]="'admin.aiConsumption.credits.budget.amountHint' | t"
        inputmode="decimal"
        [formField]="fields.totalUsd"
        [error]="fieldError('totalUsd')"
      />
      <generic-textarea
        [label]="'admin.aiConsumption.credits.budget.reason' | t"
        [rows]="4"
        [showCount]="true"
        [formField]="fields.reason"
        [error]="fieldError('reason')"
      />
      <div class="drawer-actions">
        <generic-button
          type="button"
          variant="ghost"
          [disabled]="locked()"
          (click)="cancelled.emit()"
        >
          {{ 'common.actions.cancel' | t }}
        </generic-button>
        <generic-button type="submit" variant="primary" [disabled]="locked()">
          {{ 'admin.aiConsumption.credits.budget.review' | t }}
        </generic-button>
      </div>
    </form>
  `,
  // Reuse the existing economic form layout; no new visual styles or tokens.
  styleUrl: '../key-funds-drawer/key-funds-drawer.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CourseBudgetEditorComponent {
  private readonly i18n = inject(I18nPort);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  readonly initialTotal = input.required<string>();
  readonly locked = input(false);
  readonly cancelled = output<void>();
  readonly reviewed = output<{ totalUsd: string; reason: string }>();
  readonly dirtyChange = output<boolean>();

  readonly draft = linkedSignal(() => ({ totalUsd: this.initialTotal(), reason: '' }));
  readonly dirty = computed(
    () => this.draft().totalUsd !== this.initialTotal() || this.draft().reason !== '',
  );
  readonly fields = form(this.draft, path => {
    required(path.totalUsd);
    validate(path.totalUsd, ({ value }) =>
      normalizeCourseBudgetUsd(value()) === null ? { kind: 'amount' } : null,
    );
    requiredText(path.reason);
    maxLength(path.reason, 500);
    disabled(path, () => this.locked());
  });

  constructor() {
    effect(() => this.dirtyChange.emit(this.dirty()));
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>('input')?.focus());
  }

  fieldError(field: 'totalUsd' | 'reason'): string {
    return errorOf(this.fields[field](), 'admin.aiConsumption.credits.budget.validation', key =>
      this.i18n.t(key),
    );
  }

  review(event: Event): void {
    event.preventDefault();
    if (this.locked()) return;
    void submit(this.fields, {
      action: () => {
        const totalUsd = normalizeCourseBudgetUsd(this.draft().totalUsd);
        if (totalUsd !== null) this.reviewed.emit({ totalUsd, reason: this.draft().reason.trim() });
        return Promise.resolve();
      },
      onInvalid: () => focusFirstInvalid(this.host.nativeElement, this.injector),
    });
  }
}
