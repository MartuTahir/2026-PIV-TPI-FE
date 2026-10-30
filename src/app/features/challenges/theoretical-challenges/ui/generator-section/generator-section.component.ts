import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { GenericBadge, GenericCard } from '@2026-p4-fe/ui';

/**
 * One numbered section of the generation request (HU92): its number, its title, a badge at the
 * right that says how it stands, and a hint. Presentational.
 *
 * TODO(ui-kit#K15): `GenericSectionCard` has no slot at the right of its header and its status is
 * always neutral. Back to it once the kit lets a section say its state in color.
 */
@Component({
  selector: 'app-generator-section',
  imports: [GenericBadge, GenericCard],
  template: `
    <generic-card padding="md">
      <div class="section">
        <header class="head">
          <span class="number" [attr.data-tone]="tone()" aria-hidden="true">{{ number() }}</span>
          <h2 class="title">{{ title() }}</h2>
          <generic-badge class="badge" size="sm" appearance="soft" [tone]="tone()">
            {{ badge() }}
          </generic-badge>
        </header>
        @if (hint()) {
          <p [id]="hintId()" class="hint">{{ hint() }}</p>
        }
        <ng-content />
      </div>
    </generic-card>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }

    .section {
      display: grid;
      gap: var(--space-3);
    }

    .head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2) var(--space-3);
    }

    .number {
      display: grid;
      flex: none;
      place-items: center;
      inline-size: 1.5rem;
      block-size: 1.5rem;
      border-radius: var(--radius-control);
      font-size: var(--fs-micro);
      font-weight: 600;
      color: var(--tpi-text-secondary);
      background: color-mix(in srgb, var(--tpi-text-secondary) 15%, transparent);
    }

    .number[data-tone='success'] {
      color: var(--tpi-success);
      background: color-mix(in srgb, var(--tpi-success) 15%, transparent);
    }

    .title {
      min-width: 0;
      margin: 0;
      font-size: var(--fs-h3);
      overflow-wrap: anywhere;
      color: var(--tpi-text);
    }

    .badge {
      margin-inline-start: auto;
    }

    .hint {
      margin: 0;
      color: var(--tpi-text-secondary);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GeneratorSectionComponent {
  /** Its place in the form. */
  readonly number = input.required<number>();
  readonly title = input.required<string>();
  /** How the section stands, as a short text. */
  readonly badge = input.required<string>();
  /** Green once the section is filled in. */
  readonly tone = input<'success' | 'neutral'>('neutral');
  readonly hint = input('');
  /** Id of the hint, for the group that it describes. */
  readonly hintId = input<string | null>(null);
}
