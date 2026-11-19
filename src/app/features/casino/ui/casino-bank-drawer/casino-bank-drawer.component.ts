import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  computed,
  inject,
  input,
  linkedSignal,
  model,
  output,
} from '@angular/core';
import { FormField, SchemaPath, form, required, submit, validate } from '@angular/forms/signals';

import {
  GenericButton,
  GenericCallout,
  GenericDrawer,
  GenericInput,
  GenericSelect,
  GenericSelectOption,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { FieldErrors, errorOf, focusFirstInvalid } from '../../../../core/forms';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { CasinoBank, CasinoBankConfig, CasinoRefillPeriod } from '../../data-access/casino.models';

/** What the drawer asks for: the whole bank configuration, or coins to add to its balance. */
export type CasinoBankDrawerMode = 'config' | 'topUp';

/**
 * The two changes a teacher makes to the bank of a course, in a drawer over the rooms list: set
 * its budget, refill and caps per student, or top its balance up by hand. It only collects and
 * checks the values; the page sends them.
 */
@Component({
  selector: 'app-casino-bank-drawer',
  imports: [
    FormField,
    GenericButton,
    GenericCallout,
    GenericDrawer,
    GenericInput,
    GenericSelect,
    OverlayFocusDirective,
    TPipe,
  ],
  template: `
    <generic-drawer
      [(open)]="open"
      size="md"
      [dismissable]="!saving()"
      [title]="(topUp() ? 'casino.bank.topUpTitle' : 'casino.bank.configTitle') | t"
      [subtitle]="(topUp() ? 'casino.bank.topUpSubtitle' : 'casino.bank.configSubtitle') | t"
      [closeLabel]="'casino.bank.close' | t"
    >
      <form class="body" novalidate (submit)="save($event)">
        @if (topUp()) {
          <generic-input
            type="text"
            inputmode="numeric"
            [label]="'casino.bank.topUpAmount' | t"
            [unit]="'casino.form.unit.coins' | t"
            [error]="errorOf(bankForm.amount())"
            [formField]="bankForm.amount"
          />
        } @else {
          <generic-input
            type="text"
            inputmode="numeric"
            [label]="'casino.bank.budget' | t"
            [unit]="'casino.form.unit.coins' | t"
            [hint]="'casino.bank.budgetHint' | t"
            [error]="errorOf(bankForm.budget())"
            [formField]="bankForm.budget"
          />
          <generic-select
            [label]="'casino.bank.refill' | t"
            [options]="refillOptions()"
            [formField]="bankForm.refillPeriod"
          />
          <generic-input
            type="text"
            inputmode="numeric"
            [label]="'casino.bank.maxNetWinDay' | t"
            [unit]="'casino.form.unit.coins' | t"
            [hint]="'casino.bank.capHint' | t"
            [error]="errorOf(bankForm.maxNetWinDay())"
            [formField]="bankForm.maxNetWinDay"
          />
          <generic-input
            type="text"
            inputmode="numeric"
            [label]="'casino.bank.maxNetWinWeek' | t"
            [unit]="'casino.form.unit.coins' | t"
            [hint]="'casino.bank.capHint' | t"
            [error]="errorOf(bankForm.maxNetWinWeek())"
            [formField]="bankForm.maxNetWinWeek"
          />
        }

        @if (error(); as message) {
          <generic-callout tone="danger" [live]="true">{{ message }}</generic-callout>
        }

        <div class="actions">
          <generic-button
            type="button"
            variant="ghost"
            [disabled]="saving()"
            (click)="open.set(false)"
          >
            {{ 'casino.bank.cancel' | t }}
          </generic-button>
          <generic-button type="submit" variant="primary" [disabled]="saving()">
            {{
              (saving()
                ? 'casino.bank.saving'
                : topUp()
                  ? 'casino.bank.topUpConfirm'
                  : 'casino.bank.save'
              ) | t
            }}
          </generic-button>
        </div>
      </form>
    </generic-drawer>
  `,
  styleUrl: './casino-bank-drawer.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CasinoBankDrawerComponent {
  private readonly i18n = inject(I18nPort);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  /** Whether the drawer is open (two-way). */
  readonly open = model(false);
  readonly mode = input<CasinoBankDrawerMode>('config');
  /** The bank as it is now, to start the configuration from; none while the course has no bank. */
  readonly bank = input<CasinoBank>();
  readonly saving = input(false);
  /** Why the last save failed, already translated. */
  readonly error = input('');

  readonly configured = output<CasinoBankConfig>();
  readonly toppedUp = output<number>();

  protected readonly topUp = computed(() => this.mode() === 'topUp');

  /** Every opening starts from the bank as it is, never from what was typed last time. */
  private readonly values = linkedSignal(() => {
    this.open();
    this.mode();
    const bank = this.bank();
    const refillPeriod: string = bank?.refillPeriod ?? 'WEEK';
    return {
      budget: String(bank?.bankBudget ?? ''),
      refillPeriod,
      maxNetWinDay: String(bank?.maxNetWinDay ?? ''),
      maxNetWinWeek: String(bank?.maxNetWinWeek ?? ''),
      amount: '',
    };
  });

  protected readonly bankForm = form(this.values, path => {
    /** A whole number of `min` or more, checked only in the mode that shows the field. */
    const whole = (
      field: SchemaPath<string>,
      mode: CasinoBankDrawerMode,
      min: number,
      optional = false,
    ): void => {
      if (!optional) required(field, { when: () => this.mode() === mode });
      validate(field, ctx => {
        const raw = ctx.value().trim();
        if (this.mode() !== mode || raw === '') return null;
        if (!/^\d+$/.test(raw)) return { kind: 'integer' };
        return Number(raw) < min ? { kind: 'min' } : null;
      });
    };
    whole(path.budget, 'config', 0);
    whole(path.maxNetWinDay, 'config', 1, true);
    whole(path.maxNetWinWeek, 'config', 1, true);
    whole(path.amount, 'topUp', 1);
  });

  protected readonly refillOptions = computed((): GenericSelectOption[] => {
    this.i18n.lang();
    return [
      { value: 'WEEK', label: this.i18n.t('casino.bank.refillWeek') },
      { value: 'COHORT', label: this.i18n.t('casino.bank.refillCohort') },
    ];
  });

  protected errorOf(field: FieldErrors): string {
    return errorOf(field, 'casino.bank.errors', key => this.i18n.t(key));
  }

  protected save(event: Event): void {
    event.preventDefault();
    if (this.saving()) return;
    void submit(this.bankForm, {
      action: () => {
        const values = this.values();
        if (this.topUp()) {
          this.toppedUp.emit(Number(values.amount));
        } else {
          const cap = (raw: string): number | undefined =>
            raw.trim() === '' ? undefined : Number(raw);
          this.configured.emit({
            bankBudget: Number(values.budget),
            refillPeriod: values.refillPeriod as CasinoRefillPeriod,
            maxNetWinDay: cap(values.maxNetWinDay),
            maxNetWinWeek: cap(values.maxNetWinWeek),
          });
        }
        return Promise.resolve();
      },
      onInvalid: () => focusFirstInvalid(this.host.nativeElement, this.injector),
    });
  }
}
