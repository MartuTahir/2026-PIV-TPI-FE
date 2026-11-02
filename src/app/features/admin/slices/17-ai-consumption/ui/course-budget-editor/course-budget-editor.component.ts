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

import { GenericButton, GenericInput } from '@2026-p4-fe/ui';

import { errorOf, focusFirstInvalid, requiredText } from '../../../../../../core/forms';
import { I18nPort, TPipe } from '../../../../../../core/i18n';

import {
  courseBudgetAmountError,
  courseBudgetDraftUsd,
  normalizeCourseBudgetUsd,
} from '../../data-access/course-budget-edit';

/** Inline, presentational editor. Its owner reviews the current version and sends the command. */
@Component({
  selector: 'app-course-budget-editor',
  imports: [FormField, GenericButton, GenericInput, TPipe],
  template: `
    <form class="budget-form" (submit)="review($event)" novalidate>
      <h3>
        {{
          (configured()
            ? 'admin.aiConsumption.credits.budget.modify'
            : 'admin.aiConsumption.credits.budget.configure'
          ) | t
        }}
      </h3>
      <div class="fields">
        <generic-input
          [label]="'admin.aiConsumption.credits.budget.newTotal' | t"
          inputmode="decimal"
          [placeholder]="'admin.aiConsumption.credits.budget.amountPlaceholder' | t"
          [hint]="
            fieldError('totalUsd') ? '' : ('admin.aiConsumption.credits.budget.totalHint' | t)
          "
          [formField]="fields.totalUsd"
          [error]="fieldError('totalUsd')"
        />
        <generic-input
          [label]="'admin.aiConsumption.credits.budget.reason' | t"
          [formField]="fields.reason"
          [error]="fieldError('reason')"
        />
      </div>
      <div class="actions">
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
  styleUrl: './course-budget-editor.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CourseBudgetEditorComponent {
  private readonly i18n = inject(I18nPort);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  readonly initialTotal = input.required<string>();
  readonly configured = input(false);
  readonly locked = input(false);
  readonly cancelled = output<void>();
  readonly reviewed = output<{ totalUsd: string; reason: string }>();
  readonly dirtyChange = output<boolean>();

  private readonly dotIsDecimal = (): boolean => this.i18n.locale().startsWith('en');

  /** The stored total as the admin would type it, e.g. `1,50` instead of `1.5000`. */
  private readonly startTotal = computed(() =>
    courseBudgetDraftUsd(this.initialTotal(), this.i18n.locale().startsWith('en') ? '.' : ','),
  );
  readonly draft = linkedSignal<string, { totalUsd: string; reason: string }>({
    source: this.startTotal,
    computation: (totalUsd, previous) =>
      previous && (previous.value.totalUsd !== previous.source || previous.value.reason !== '')
        ? previous.value
        : { totalUsd, reason: '' },
  });
  readonly dirty = computed(
    () => this.draft().totalUsd !== this.startTotal() || this.draft().reason !== '',
  );
  readonly fields = form(this.draft, path => {
    required(path.totalUsd);
    validate(path.totalUsd, ({ value }) => {
      const kind = courseBudgetAmountError(value(), this.dotIsDecimal());
      return kind === null ? null : { kind };
    });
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
        const totalUsd = normalizeCourseBudgetUsd(this.draft().totalUsd, true, this.dotIsDecimal());
        if (totalUsd !== null) this.reviewed.emit({ totalUsd, reason: this.draft().reason.trim() });
        return Promise.resolve();
      },
      onInvalid: () => focusFirstInvalid(this.host.nativeElement, this.injector),
    });
  }
}
