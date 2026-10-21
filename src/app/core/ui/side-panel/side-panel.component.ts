import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { GenericButtonStyle } from '@2026-p4-fe/ui';

import { TPipe } from '../../i18n';

/**
 * Frame of a panel that sits beside a table (title, close button, scrolling body and
 * actions pinned to the bottom). It fills the height its parent gives it, so a flex row
 * makes it as tall as the table next to it. Actions go in
 * `<ng-container ngProjectAs="[panelActions]">` so each button is a direct flex item.
 */
@Component({
  selector: 'app-side-panel',
  standalone: true,
  imports: [GenericButtonStyle, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'region', '[attr.aria-label]': 'heading()' },
  template: `
    <header class="head">
      <div>
        <h3 class="title">{{ heading() }}</h3>
        @if (subtitle()) {
          <span class="subtitle">{{ subtitle() }}</span>
        }
      </div>
      <button
        type="button"
        genericButton
        variant="ghost"
        size="sm"
        [disabled]="closeDisabled()"
        [attr.aria-label]="closeLabel() || null"
        (click)="closed.emit()"
      >
        {{ 'common.actions.close' | t }}
      </button>
    </header>

    <div class="body">
      <ng-content />
    </div>

    <div class="actions">
      <ng-content select="[panelActions]" />
    </div>
  `,
  styles: `
    /* Same frame as the kit table (tpi-table-wrap), so panel and table edges match. */
    :host {
      display: flex;
      flex: 1;
      flex-direction: column;
      min-height: 0;
      background: var(--bg-surface);
      border: var(--border-width) solid var(--border-subtle);
      border-radius: var(--radius-card);
    }

    .head {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 0.75rem;
      padding: 1rem 1.25rem 0.625rem;
      border-bottom: 1px solid var(--border-subtle);
    }

    .title {
      margin: 0;
      font-size: 1.125rem;
      font-weight: 700;
      line-height: 1.25;
      color: var(--tpi-text);
    }

    .subtitle {
      display: inline-block;
      margin-top: 0.25rem;
      font-size: 0.8125rem;
      font-weight: 600;
      color: var(--tpi-text-secondary);
    }

    .body {
      flex: 1;
      min-height: 0;
      padding: 1rem 1.25rem;
      overflow-y: auto;
    }

    .actions {
      display: flex;
      justify-content: flex-end;
      gap: 0.75rem;
      padding: 0.75rem 1.25rem;
      border-top: 1px solid var(--border-subtle);
    }
  `,
})
export class SidePanelComponent {
  readonly heading = input.required<string>();
  /** Secondary line under the title, e.g. whose data is being edited. */
  readonly subtitle = input<string>();
  /**
   * Accessible name of the close button when the visible «Cerrar» is not enough to tell it apart
   * from the panel's own actions, e.g. «Cerrar panel de rol». It should start with the visible text.
   */
  readonly closeLabel = input('');
  /** Blocks closing while a request is in flight. */
  readonly closeDisabled = input(false);
  readonly closed = output();
}
