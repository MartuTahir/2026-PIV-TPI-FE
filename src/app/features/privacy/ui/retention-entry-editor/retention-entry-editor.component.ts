import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { GenericBadge, GenericInput } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import type { Floor, Term } from '../../data-access/privacy.models';
import { validateTerms } from '../../data-access/retention-floors';

/**
 * Edits the term (in days) of each data key of a retention template. The floors the platform
 * publishes are checked here too, so the editor says "not below 2 years" before sending; the back
 * end still decides. A term of category A is never edited: its immediate deletion is not optional.
 */
@Component({
  selector: 'app-retention-entry-editor',
  standalone: true,
  imports: [GenericBadge, GenericInput, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ul class="entries" [attr.aria-label]="'privacy.templates.entries' | t">
      @for (entry of entries(); track entry.term.dataKey) {
        <li class="entry">
          <div class="name">
            <strong>{{ entry.name }}</strong>
            <generic-badge size="sm" tone="neutral">{{ entry.category }}</generic-badge>
          </div>
          @if (entry.locked) {
            <span class="locked">{{ 'privacy.templates.immediateLocked' | t }}</span>
          } @else {
            <generic-input
              type="number"
              [label]="'privacy.templates.days' | t"
              [labelHidden]="true"
              [ariaLabel]="entry.name"
              [disabled]="readonly()"
              [value]="entry.value"
              [error]="entry.error"
              [hint]="entry.hint"
              (valueChange)="change(entry.term, $event)"
            />
          }
        </li>
      }
    </ul>
  `,
  styles: `
    .entries {
      display: grid;
      gap: var(--space-3, 0.75rem);
      list-style: none;
      margin: 0;
      padding: 0;
    }
    .entry {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 12rem;
      gap: var(--space-3, 0.75rem);
      align-items: start;
    }
    .name {
      display: flex;
      gap: var(--space-2, 0.5rem);
      align-items: center;
      flex-wrap: wrap;
    }
    .locked {
      color: var(--tpi-text-secondary);
    }
    @media (max-width: 40rem) {
      .entry {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class RetentionEntryEditorComponent {
  private readonly i18n = inject(I18nPort);

  readonly terms = input<readonly Term[]>([]);
  readonly floors = input<readonly Floor[]>([]);
  readonly readonly = input(false);
  readonly termsChange = output<readonly Term[]>();

  private readonly issues = computed(() => validateTerms(this.terms(), this.floors()));

  protected readonly entries = computed(() => {
    this.i18n.lang();
    const issues = this.issues();
    return this.terms().map(term => {
      const issue = issues.find(item => item.dataKey === term.dataKey);
      return {
        term,
        name: this.i18n.t(`privacy.dataKeys.${term.dataKey}`),
        category: String(term.category ?? ''),
        locked: term.category === 'A',
        value: term.termDays == null ? '' : String(term.termDays),
        error: issue?.blocking ? this.i18n.t(`privacy.templates.issues.${issue.issue}`) : '',
        hint:
          issue && !issue.blocking ? this.i18n.t(`privacy.templates.issues.${issue.issue}`) : '',
      };
    });
  });

  protected change(term: Term, raw: string): void {
    const days = raw.trim() === '' ? null : Math.max(0, Math.trunc(Number(raw)));
    if (days !== null && Number.isNaN(days)) return;
    this.termsChange.emit(
      this.terms().map(item =>
        item.dataKey === term.dataKey ? { ...item, termDays: days } : item,
      ),
    );
  }
}
