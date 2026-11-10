import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { GenericBadge, GenericInput, GenericTitle, type Tone } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import {
  DATA_SECTIONS,
  dataKeyCategory,
  dataKeyName,
  dataKeySection,
  formatDays,
  isImmediate,
} from '../../data-access/data-keys';
import type { Floor, Term } from '../../data-access/privacy.models';
import { validateTerms } from '../../data-access/retention-floors';

const CATEGORY_TONES: Record<string, Tone> = {
  A: 'neutral',
  B: 'primary',
  C: 'gold',
  D: 'success',
};

/**
 * Edits the term (in days) of each datum of a retention template, grouped by section. Each datum
 * says what happens to it (a named badge with the letter as detail) and the floor and the
 * recommended term the platform publishes. The floors are checked here too; the back end still
 * decides. A datum of category A is never edited, in any view: its immediate deletion is not
 * optional.
 */
@Component({
  selector: 'app-retention-entry-editor',
  standalone: true,
  imports: [GenericBadge, GenericInput, GenericTitle, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (group of groups(); track group.section) {
      <section class="group">
        <generic-title [level]="3">{{ 'privacy.dataSections.' + group.section | t }}</generic-title>
        <div class="legend" aria-hidden="true">
          <span>{{ 'privacy.templates.columns.data' | t }}</span>
          <span>{{ 'privacy.templates.columns.days' | t }}</span>
        </div>
        <div role="list" class="entries">
          @for (entry of group.entries; track entry.term.dataKey) {
            <div role="listitem" class="entry">
              <div class="name">
                <strong>{{ entry.name }}</strong>
                <generic-badge size="sm" [tone]="entry.tone">
                  {{ 'privacy.categories.' + entry.category + '.name' | t }} · {{ entry.category }}
                </generic-badge>
              </div>
              @if (entry.locked) {
                <span class="locked">{{ 'privacy.templates.immediateLocked' | t }}</span>
              } @else {
                <generic-input
                  type="number"
                  [label]="'privacy.templates.days' | t"
                  [labelHidden]="true"
                  [placeholder]="'privacy.terms.noLimit' | t"
                  [ariaLabel]="entry.name"
                  [disabled]="readonly()"
                  [value]="entry.value"
                  [error]="entry.error"
                  [hint]="entry.hint"
                  (valueChange)="change(entry.term, $event)"
                />
              }
            </div>
          }
        </div>
      </section>
    }
  `,
  styleUrl: './retention-entry-editor.component.css',
})
export class RetentionEntryEditorComponent {
  private readonly i18n = inject(I18nPort);

  readonly terms = input<readonly Term[]>([]);
  readonly floors = input<readonly Floor[]>([]);
  readonly readonly = input(false);
  readonly termsChange = output<readonly Term[]>();

  private readonly issues = computed(() => validateTerms(this.terms(), this.floors()));

  protected readonly groups = computed(() => {
    this.i18n.lang();
    const issues = this.issues();
    const floors = new Map(this.floors().map(floor => [String(floor.category), floor]));
    const entries = this.terms().map(term => {
      const issue = issues.find(item => item.dataKey === term.dataKey);
      const category = dataKeyCategory(term);
      const floor = floors.get(category);
      const issueText = issue ? this.i18n.t(`privacy.templates.issues.${issue.issue}`) : '';
      return {
        term,
        section: dataKeySection(term.dataKey),
        name: dataKeyName(this.i18n, term.dataKey),
        category,
        tone: CATEGORY_TONES[category] ?? 'neutral',
        locked: isImmediate(term),
        value: term.termDays == null ? '' : String(term.termDays),
        error: issue?.blocking ? issueText : '',
        hint: [issue && !issue.blocking ? issueText : '', this.floorLine(floor)]
          .filter(Boolean)
          .join(' '),
      };
    });
    return DATA_SECTIONS.map(section => ({
      section,
      entries: entries.filter(entry => entry.section === section),
    })).filter(group => group.entries.length > 0);
  });

  /** "Mínimo: 2 años · Recomendado: 5 años", with only what the platform published. */
  private floorLine(floor: Floor | undefined): string {
    if (!floor) return '';
    const min = floor.minDays == null ? null : formatDays(this.i18n, floor.minDays);
    const recommended =
      floor.recommendedDays == null ? null : formatDays(this.i18n, floor.recommendedDays);
    if (min && recommended) return this.i18n.t('privacy.templates.floorLine', { min, recommended });
    if (min) return this.i18n.t('privacy.templates.floorMin', { min });
    if (recommended) return this.i18n.t('privacy.templates.floorRecommended', { recommended });
    return '';
  }

  protected change(term: Term, raw: string): void {
    // A is never edited, whatever the view asks for.
    if (isImmediate(term)) return;
    const days = raw.trim() === '' ? null : Math.max(0, Math.trunc(Number(raw)));
    if (days !== null && Number.isNaN(days)) return;
    this.termsChange.emit(
      this.terms().map(item =>
        item.dataKey === term.dataKey ? { ...item, termDays: days } : item,
      ),
    );
  }
}
