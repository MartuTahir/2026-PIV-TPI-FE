import { ChangeDetectionStrategy, Component } from '@angular/core';

import { GenericBadge, GenericDisclosure } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';

/** What each kind of data (A to D) means and from when its term counts, in plain words. */
@Component({
  selector: 'app-term-categories-legend',
  standalone: true,
  imports: [GenericBadge, GenericDisclosure, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <generic-disclosure [title]="'privacy.templates.legend.title' | t">
      <div role="list" class="kinds">
        @for (kind of kinds; track kind.letter) {
          <div role="listitem" class="kind">
            <generic-badge size="sm" [tone]="kind.tone">
              {{ 'privacy.categories.' + kind.letter + '.name' | t }} · {{ kind.letter }}
            </generic-badge>
            <p>{{ 'privacy.templates.legend.' + kind.letter | t }}</p>
          </div>
        }
      </div>
    </generic-disclosure>
  `,
  styleUrl: './term-categories-legend.component.css',
})
export class TermCategoriesLegendComponent {
  protected readonly kinds = [
    { letter: 'A', tone: 'neutral' },
    { letter: 'B', tone: 'primary' },
    { letter: 'C', tone: 'gold' },
    { letter: 'D', tone: 'success' },
  ] as const;
}
