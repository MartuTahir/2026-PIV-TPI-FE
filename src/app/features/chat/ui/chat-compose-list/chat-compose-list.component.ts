import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import {
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericCheckbox,
  GenericInput,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { FRIEND_GROUP_TITLE_MAX_LENGTH } from '../../data-access/chat.models';
import type { PanelDirectoryPerson } from '../../data-access/chat-panel.models';

function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * People the "+" of the chat opens: everyone the caller can reach, filtered by the panel search.
 * One person gets a 1:1 request. Marking at least one turns on "Crear grupo", which asks for a name.
 */
@Component({
  selector: 'app-chat-compose-list',
  standalone: true,
  imports: [
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericCheckbox,
    GenericInput,
    TPipe,
  ],
  template: `
    <div class="compose">
      <div class="compose-create">
        @if (askingName()) {
          <form class="compose-name" (submit)="$event.preventDefault(); confirmGroup()">
            <generic-input
              [label]="'chat.newGroup.nameLabel' | t"
              [placeholder]="'chat.newGroup.namePlaceholder' | t"
              [maxlength]="titleMax"
              [disabled]="busy()"
              [value]="name()"
              (valueChange)="name.set($event)"
            />
            <generic-button
              type="button"
              size="sm"
              [disabled]="busy() || selectedCount() < 1"
              (click)="confirmGroup()"
            >
              {{ 'chat.compose.createGroup' | t }}
            </generic-button>
          </form>
        } @else {
          <generic-button
            variant="secondary"
            size="sm"
            type="button"
            [disabled]="selectedCount() < 1 || busy()"
            (click)="askingName.set(true)"
          >
            {{ 'chat.compose.createGroup' | t }}
          </generic-button>
        }
      </div>

      @if (error(); as message) {
        <generic-callout tone="danger" [title]="'chat.newGroup.errorTitle' | t">
          <p class="compose-empty">{{ message }}</p>
        </generic-callout>
      }

      @if (visible().length === 0) {
        <p class="compose-empty">{{ 'chat.compose.empty' | t }}</p>
      } @else {
        <ul class="compose-list">
          @for (person of visible(); track person.userId) {
            <li class="compose-row">
              <generic-checkbox
                [label]="person.name"
                [checked]="isSelected(person)"
                [disabled]="busy()"
                (checkedChange)="toggle(person, $event)"
              />
              <generic-button
                variant="ghost"
                size="sm"
                type="button"
                [disabled]="busy()"
                (click)="write.emit(person)"
              >
                {{ 'chat.compose.write' | t }}
              </generic-button>
            </li>
          }
        </ul>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }

    .compose {
      display: flex;
      flex-direction: column;
      gap: var(--space-2);
      min-width: 0;
      padding: var(--space-2);
    }

    .compose-create {
      display: flex;
      justify-content: flex-start;
    }

    .compose-name {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      gap: var(--space-2);
      width: 100%;
    }

    .compose-name generic-input {
      flex: 1 1 10rem;
      min-width: 0;
    }

    .compose-empty {
      margin: 0;
      color: var(--text-muted);
      font-size: var(--fs-small);
    }

    .compose-list {
      display: flex;
      flex-direction: column;
      gap: var(--space-1);
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .compose-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-2);
      min-width: 0;
      padding: var(--space-1) var(--space-2);
      border-radius: var(--radius-control);
    }

    .compose-row generic-checkbox {
      min-width: 0;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatComposeListComponent {
  readonly people = input.required<readonly PanelDirectoryPerson[]>();
  /** Text of the search at the top of the chat. */
  readonly query = input('');
  readonly busy = input(false);
  readonly error = input<string | null>(null);

  readonly write = output<PanelDirectoryPerson>();
  readonly create = output<{ title: string; memberIds: readonly string[] }>();

  protected readonly titleMax = FRIEND_GROUP_TITLE_MAX_LENGTH;
  protected readonly name = signal('');
  protected readonly askingName = signal(false);
  private readonly selected = signal<ReadonlySet<string>>(new Set());

  protected readonly selectedCount = computed(() => this.selected().size);

  protected readonly visible = computed(() => {
    const query = fold(this.query());
    const people = this.people();
    if (!query) return people;
    return people.filter(person =>
      fold(`${person.name} ${person.courseTag ?? ''}`).includes(query),
    );
  });

  protected isSelected(person: PanelDirectoryPerson): boolean {
    return this.selected().has(person.userId);
  }

  protected toggle(person: PanelDirectoryPerson, checked: boolean): void {
    const next = new Set(this.selected());
    if (checked) next.add(person.userId);
    else next.delete(person.userId);
    this.selected.set(next);
    if (next.size < 1) this.askingName.set(false);
  }

  protected confirmGroup(): void {
    if (this.busy() || this.selected().size < 1) return;
    this.create.emit({ title: this.name().trim(), memberIds: [...this.selected()] });
  }
}
