import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCheckbox,
  GenericDropdown,
  GenericMenuItem,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';
import { NotebookSource, isAskable, isProcessing } from '../../../data-access/notebook.models';

/** What the student can do with an own source from its menu. */
export type NotebookSourceAction = 'edit' | 'retry' | 'delete';

/**
 * One source of the notebook: its checkbox, its state said in words (never only by colour), its
 * labels and, when it failed, why. An own source also has a menu to rename, label, retry or delete.
 */
@Component({
  selector: 'app-notebook-source-item',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericCheckbox,
    GenericDropdown,
    GenericSpinner,
    TPipe,
  ],
  template: `
    <div class="row">
      <generic-checkbox
        class="check"
        [label]="source().name"
        [checked]="checked()"
        [disabled]="!askable()"
        (checkedChange)="checkedChange.emit($event)"
      />
      @if (own()) {
        <generic-dropdown
          iconOnly
          size="sm"
          align="right"
          [label]="'courses.notebook.sources.options' | t: { name: source().name }"
          [items]="menu()"
          (itemSelect)="pick($event)"
        />
      }
    </div>

    <p class="meta">
      @if (own()) {
        @if (processing()) {
          <generic-badge tone="gold" appearance="outline" size="sm">
            <generic-spinner size="sm" />
            {{ 'courses.notebook.sources.state.' + source().state | t }}
          </generic-badge>
        } @else if (source().state === 'failed') {
          <generic-badge tone="danger" appearance="outline" size="sm">
            {{ 'courses.notebook.sources.state.failed' | t }}
          </generic-badge>
        } @else {
          <generic-badge tone="success" appearance="outline" size="sm">
            {{ 'courses.notebook.sources.state.ready' | t }}
          </generic-badge>
        }
        @for (label of source().labels; track label) {
          <generic-badge tone="neutral" size="sm">{{ label }}</generic-badge>
        }
      } @else {
        <span>{{ 'courses.notebook.sources.course' | t }}</span>
      }
      <span>· {{ 'courses.notebook.sources.kind.' + source().kind | t }}</span>
    </p>

    @if (processing()) {
      <p class="hint">{{ 'courses.notebook.sources.notReady' | t }}</p>
    }

    @if (source().failure; as failure) {
      <generic-callout tone="danger" density="compact" class="failure">
        {{ failure.message }}
        @if (failure.retryable) {
          <generic-button action variant="secondary" size="sm" (click)="action.emit('retry')">
            {{ 'courses.notebook.sources.retry' | t }}
          </generic-button>
        }
      </generic-callout>
    }
  `,
  styles: `
    :host {
      display: block;
    }

    .row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-2);
    }

    .check {
      min-inline-size: 0;
      overflow-wrap: anywhere;
    }

    .meta,
    .hint {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-1) var(--space-2);
      margin: 0;
      padding-inline-start: var(--space-6);
      color: var(--tpi-text-secondary);
      font-size: var(--fs-small);
    }

    .failure {
      display: block;
      margin-block-start: var(--space-2);
      margin-inline-start: var(--space-6);
    }
  `,
})
export class NotebookSourceItemComponent {
  private readonly i18n = inject(I18nPort);

  readonly source = input.required<NotebookSource>();
  readonly checked = input(false);

  readonly checkedChange = output<boolean>();
  readonly action = output<NotebookSourceAction>();

  protected readonly own = computed(() => this.source().origin === 'own');
  protected readonly askable = computed(() => isAskable(this.source()));
  protected readonly processing = computed(() => isProcessing(this.source()));

  protected readonly menu = computed<GenericMenuItem[]>(() => {
    const source = this.source();
    const items: GenericMenuItem[] = [
      { id: 'edit', label: this.i18n.t('courses.notebook.sources.edit') },
    ];
    if (source.failure?.retryable) {
      items.push({ id: 'retry', label: this.i18n.t('courses.notebook.sources.retry') });
    }
    items.push({
      id: 'delete',
      label: this.i18n.t('courses.notebook.sources.delete'),
      danger: true,
    });
    return items;
  });

  protected pick(item: GenericMenuItem): void {
    this.action.emit(item.id as NotebookSourceAction);
  }
}
