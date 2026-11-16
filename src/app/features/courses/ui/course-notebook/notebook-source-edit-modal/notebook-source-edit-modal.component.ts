import {
  ChangeDetectionStrategy,
  Component,
  effect,
  input,
  model,
  output,
  signal,
  untracked,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericCheckbox,
  GenericInput,
  GenericModal,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../core/i18n';
import { NotebookLabel, NotebookSource } from '../../../data-access/notebook.models';

/** The new name and labels of an own source. */
export interface NotebookSourceEdit {
  readonly name: string;
  readonly labelIds: readonly string[];
}

/** "Editar fuente": rename an own source, set its labels and create a new label on the way. */
@Component({
  selector: 'app-notebook-source-edit-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [GenericButton, GenericCallout, GenericCheckbox, GenericInput, GenericModal, TPipe],
  template: `
    <generic-modal
      size="md"
      [open]="open()"
      (openChange)="open.set($event)"
      [title]="'courses.notebook.edit.title' | t"
    >
      <div class="body">
        <generic-input
          [label]="'courses.notebook.edit.name' | t"
          [value]="name()"
          (valueChange)="name.set($event)"
        />

        <fieldset class="labels">
          <legend>{{ 'courses.notebook.edit.labels' | t }}</legend>
          @for (label of labels(); track label.id) {
            <generic-checkbox
              [label]="label.name"
              [checked]="chosen().has(label.id)"
              (checkedChange)="setLabel(label.id, $event)"
            />
          } @empty {
            <p class="hint">{{ 'courses.notebook.edit.noLabels' | t }}</p>
          }
        </fieldset>

        <div class="new-label">
          <generic-input
            class="new-label-input"
            [label]="'courses.notebook.edit.newLabel' | t"
            [value]="newLabel()"
            (valueChange)="newLabel.set($event)"
          />
          <generic-button
            variant="secondary"
            [disabled]="busy() || newLabel().trim() === ''"
            (click)="createLabel()"
          >
            {{ 'courses.notebook.edit.createLabel' | t }}
          </generic-button>
        </div>

        @if (failed()) {
          <generic-callout tone="danger" density="compact" [live]="true">
            {{ 'courses.notebook.edit.failed' | t }}
          </generic-callout>
        }
      </div>

      <div footer class="actions">
        <generic-button variant="secondary" [disabled]="busy()" (click)="open.set(false)">
          {{ 'courses.notebook.edit.cancel' | t }}
        </generic-button>
        <generic-button
          variant="primary"
          [disabled]="busy() || name().trim() === ''"
          (click)="save()"
        >
          {{ 'courses.notebook.edit.save' | t }}
        </generic-button>
      </div>
    </generic-modal>
  `,
  styles: `
    .body {
      display: flex;
      flex-direction: column;
      gap: var(--space-3);
    }

    .labels {
      display: flex;
      flex-direction: column;
      gap: var(--space-2);
      margin: 0;
      padding: 0;
      border: 0;
    }

    .labels legend {
      padding: 0;
      margin-block-end: var(--space-1);
      font-weight: 600;
    }

    .new-label {
      display: flex;
      align-items: flex-end;
      gap: var(--space-2);
    }

    .new-label-input {
      flex: 1;
    }

    .hint {
      margin: 0;
      color: var(--tpi-text-secondary);
      font-size: var(--fs-small);
    }

    .actions {
      display: flex;
      justify-content: flex-end;
      gap: var(--space-2);
    }
  `,
})
export class NotebookSourceEditModalComponent {
  readonly open = model(false);
  readonly source = input<NotebookSource | null>(null);
  readonly labels = input<readonly NotebookLabel[]>([]);
  readonly busy = input(false);
  readonly failed = input(false);

  readonly saved = output<NotebookSourceEdit>();
  readonly labelCreated = output<string>();

  protected readonly name = signal('');
  protected readonly chosen = signal<ReadonlySet<string>>(new Set());
  protected readonly newLabel = signal('');

  constructor() {
    // Opening it on a source starts from that source: its name and the labels it has.
    effect(() => {
      const source = this.source();
      if (!this.open() || !source) return;
      untracked(() => {
        this.name.set(source.name);
        this.chosen.set(
          new Set(
            this.labels()
              .filter(l => source.labels.includes(l.name))
              .map(l => l.id),
          ),
        );
        this.newLabel.set('');
      });
    });
  }

  protected setLabel(id: string, selected: boolean): void {
    const next = new Set(this.chosen());
    if (selected) next.add(id);
    else next.delete(id);
    this.chosen.set(next);
  }

  protected createLabel(): void {
    const name = this.newLabel().trim();
    if (!name) return;
    this.labelCreated.emit(name);
    this.newLabel.set('');
  }

  protected save(): void {
    this.saved.emit({ name: this.name().trim(), labelIds: [...this.chosen()] });
  }
}
