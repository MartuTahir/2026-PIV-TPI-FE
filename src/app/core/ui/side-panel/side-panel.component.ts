import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

/**
 * Frame of a panel that sits beside a table (title, close button, scrolling body and
 * actions pinned to the bottom). It fills the height its parent gives it, so a flex row
 * makes it as tall as the table next to it. Actions go in
 * `<ng-container ngProjectAs="[panelActions]">` so each button is a direct flex item.
 */
@Component({
  selector: 'app-side-panel',
  standalone: true,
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
        class="close"
        [attr.aria-label]="closeLabel()"
        [disabled]="closeDisabled()"
        (click)="closed.emit()"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M18 6 6 18M6 6l12 12" />
        </svg>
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

    .close {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 2rem;
      height: 2rem;
      padding: 0;
      border: 0;
      border-radius: var(--radius-control, 4px);
      background: transparent;
      color: var(--tpi-text-secondary);
      cursor: pointer;
    }

    .close svg {
      width: 1rem;
      height: 1rem;
      fill: none;
      stroke: currentcolor;
      stroke-width: 2;
      stroke-linecap: round;
    }

    .close:focus-visible {
      outline: 2px solid var(--tpi-primary);
      outline-offset: 2px;
    }

    .close:hover:not(:disabled) {
      background: color-mix(in srgb, var(--tpi-text) 10%, transparent);
      color: var(--tpi-text);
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
  readonly closeLabel = input('Cerrar panel');
  /** Blocks closing while a request is in flight. */
  readonly closeDisabled = input(false);
  readonly closed = output();
}
