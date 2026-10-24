import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

import { I18nPort } from '../../../core/i18n';

/** One entry of the list: the value the parent stores and the text the user reads and searches. */
export interface SearchableSelectOption {
  value: string;
  label: string;
  /** Extra hidden text that can find this option without exposing it in the list. */
  searchTerms?: readonly string[];
}

/** Unique ids per instance, so two pickers on one page never share their list or label. */
let nextInstanceId = 0;

/** Lower case without accents, so "programacion" finds "Programación". */
function normalize(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/**
 * Single-choice picker with a search box (WAI-ARIA combobox with a listbox popup). It reads as a
 * select: a click opens the whole list; typing filters it, ignoring case and accents. Arrow keys
 * move through the list, Enter picks, Escape closes and keeps the current value. Same look and
 * motion as the Backoffice multi-select filters. The parent owns the value.
 *
 * Shared because the kit has no searchable combobox yet; the standard picker for more than ~15
 * options or options read from the server.
 * TODO(ui-kit#162): replace with the kit searchable combobox once it ships.
 */
@Component({
  selector: 'app-searchable-select',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:click)': 'onDocumentClick($event)',
  },
  template: `
    <div class="field tpi-field">
      <label [for]="id + '-input'">
        {{ label() }}
        @if (required()) {
          <span class="field-required">({{ requiredLabel() }})</span>
        }
      </label>
      <div
        class="control tpi-control"
        [class.is-open]="isOpen()"
        [class.is-disabled]="disabled()"
        [attr.title]="disabled() ? disabledHint() || null : null"
      >
        <svg class="search-icon" viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
        <input
          #inputRef
          [id]="id + '-input'"
          class="input"
          type="text"
          role="combobox"
          autocomplete="off"
          aria-autocomplete="list"
          [attr.aria-expanded]="isOpen()"
          [attr.aria-controls]="id + '-list'"
          [attr.aria-activedescendant]="activeOptionId()"
          [attr.aria-invalid]="error() ? 'true' : null"
          [attr.aria-required]="required() ? 'true' : null"
          [attr.aria-describedby]="describedBy()"
          [placeholder]="placeholder()"
          [disabled]="disabled()"
          [value]="text()"
          (click)="openList()"
          (input)="onType($any($event.target).value)"
          (keydown)="onKeydown($event)"
        />
        <!-- Native button: Not GenericIconButton to avoid visual regression (nested border/bg). See PR #1240 review. -->
        <button
          type="button"
          class="chevron-btn"
          tabindex="-1"
          aria-label="Desplegar opciones"
          aria-haspopup="listbox"
          [attr.aria-expanded]="isOpen()"
          [attr.aria-controls]="id + '-list'"
          [disabled]="disabled()"
          (click)="toggleList()"
        >
          <svg class="chevron" [class.open]="isOpen()" viewBox="0 0 24 24" aria-hidden="true">
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </button>
      </div>

      @if (isOpen()) {
        <ul class="list" role="listbox" [id]="id + '-list'" [attr.aria-label]="label()">
          @for (option of filtered(); track option.value; let index = $index) {
            <!-- Focus stays in the input (aria-activedescendant); tabindex -1 and the Enter
                 handler only cover an option focused some other way. -->
            <li
              role="option"
              class="option"
              tabindex="-1"
              [id]="id + '-option-' + index"
              [class.is-active]="index === activeIndex()"
              [attr.aria-selected]="option.value === value()"
              (mousedown)="$event.preventDefault()"
              (click)="pick(option)"
              (keydown.enter)="pick(option)"
              (mouseenter)="activeIndex.set(index)"
            >
              {{ option.label }}
            </li>
          } @empty {
            <li class="empty" role="presentation">{{ noResultsLabel() }}</li>
          }
        </ul>
      }

      @if (error()) {
        <p class="field-error" role="alert" [id]="id + '-error'">{{ error() }}</p>
      } @else if (hint()) {
        <p class="field-hint" [id]="id + '-hint'">{{ hint() }}</p>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .field {
      position: relative;
    }

    .field-required {
      font-weight: 400;
    }

    .field-hint,
    .field-error {
      margin: 0;
      font-size: var(--fs-small);
    }

    .field-hint {
      color: var(--tpi-text-secondary);
    }

    .field-error {
      color: var(--tpi-danger);
    }

    /* Height, padding, border and font come from the kit's .tpi-control: 38px like every field. */
    .control {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      transition: border-color 0.15s;
    }

    .control:hover:not(.is-disabled) {
      border-color: color-mix(in srgb, var(--tpi-text) 30%, transparent);
    }

    .control:focus-within {
      outline: 2px solid var(--tpi-primary, #38bdf8);
      outline-offset: 1px;
    }

    .control.is-disabled {
      opacity: 0.6;
      cursor: not-allowed;
    }

    .input {
      flex: 1 1 auto;
      min-width: 0;
      height: 100%;
      padding: 0;
      border: 0;
      background: none;
      font: inherit;
      color: inherit;
      outline: none;
      text-overflow: ellipsis;
    }

    .input::placeholder {
      color: var(--tpi-text-secondary, #94a3b8);
    }

    .input:disabled {
      cursor: not-allowed;
    }

    .search-icon,
    .chevron {
      flex: none;
      width: 16px;
      height: 16px;
      fill: none;
      stroke: currentcolor;
      stroke-width: 2;
      color: var(--tpi-text-secondary, #94a3b8);
    }

    .chevron-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 0;
      background: transparent;
      border: 0;
      cursor: pointer;
      color: inherit;
    }

    .chevron-btn:disabled {
      cursor: not-allowed;
    }

    .chevron {
      transition: transform 0.2s ease;
    }

    .chevron.open {
      transform: rotate(180deg);
    }

    .list {
      position: absolute;
      top: calc(100% + 0.375rem);
      left: 0;
      z-index: 50;
      width: 100%;
      max-height: 16rem;
      margin: 0;
      padding: 0.375rem;
      overflow-y: auto;
      list-style: none;
      background: var(--tpi-surface, #1e293b);
      border: 1px solid var(--tpi-border, rgb(255 255 255 / 18%));
      border-radius: 0.625rem;
      box-shadow:
        0 10px 25px -5px rgb(0 0 0 / 50%),
        0 8px 10px -6px rgb(0 0 0 / 40%);
      animation: searchable-open 0.18s ease-out;
    }

    @keyframes searchable-open {
      from {
        opacity: 0;
        transform: translateY(-4px);
      }

      to {
        opacity: 1;
        transform: translateY(0);
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .list,
      .chevron {
        animation: none;
        transition: none;
      }
    }

    .option {
      padding: 0.5rem 0.625rem;
      border-radius: 0.375rem;
      font-size: var(--fs-ui);
      color: var(--tpi-text, #f8fafc);
      cursor: pointer;
    }

    .option.is-active {
      background: color-mix(in srgb, var(--tpi-primary) 14%, transparent);
    }

    .option[aria-selected='true'] {
      font-weight: 600;
      color: var(--tpi-primary, #38bdf8);
    }

    .empty {
      padding: 0.5rem 0.625rem;
      font-size: var(--fs-ui);
      color: var(--tpi-text-secondary, #94a3b8);
    }
  `,
})
export class SearchableSelectComponent {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly i18n = inject(I18nPort);
  private readonly inputRef = viewChild<ElementRef<HTMLInputElement>>('inputRef');

  readonly label = input.required<string>();
  readonly options = input<SearchableSelectOption[]>([]);
  /** Value of the picked option; empty when nothing is picked. */
  readonly value = input('');
  /** Shown while nothing is picked, and as the prompt when there is nothing to pick. */
  readonly placeholder = input('Buscar…');
  readonly noResultsLabel = input('Sin coincidencias');
  readonly disabled = input(false);
  /** Why the picker is disabled, shown as its tooltip (e.g. there is nothing to pick yet). */
  readonly disabledHint = input('');
  /** Help under the field; it gives way to the error while there is one. */
  readonly hint = input('');
  /** What is wrong with the choice; marks the field invalid and is announced. */
  readonly error = input('');
  /** Whether a choice is mandatory, said in text and to assistive technology. */
  readonly required = input(false);
  /** The word that says it, so the host can translate it. */
  readonly requiredLabel = input('obligatorio');

  /** Emits the value of the option the user picks. */
  readonly valueChange = output<string>();

  readonly id = `searchable-select-${nextInstanceId++}`;
  readonly isOpen = signal(false);
  /** What the user typed since the list opened; empty shows every option. */
  readonly query = signal('');
  readonly activeIndex = signal(0);

  readonly toggleListLabel = computed(() => {
    this.i18n.lang();
    return this.i18n.t(
      this.isOpen() ? 'core.searchableSelect.hideOptions' : 'core.searchableSelect.showOptions',
    );
  });

  readonly selectedLabel = computed(
    () => this.options().find(option => option.value === this.value())?.label ?? '',
  );

  /** While open the box holds the search; closed, it shows the picked option. */
  readonly text = computed(() => (this.isOpen() ? this.query() : this.selectedLabel()));

  readonly filtered = computed(() => {
    const query = normalize(this.query().trim());
    return query === ''
      ? this.options()
      : this.options().filter(
          option =>
            normalize(option.label).includes(query) ||
            (option.searchTerms?.some(term => normalize(term).includes(query)) ?? false),
        );
  });

  readonly activeOptionId = computed(() =>
    this.isOpen() && this.filtered().length > 0 ? `${this.id}-option-${this.activeIndex()}` : null,
  );

  /** The message that describes the input: the error, or else the hint. */
  readonly describedBy = computed(() => {
    if (this.error()) {
      return `${this.id}-error`;
    }
    return this.hint() ? `${this.id}-hint` : null;
  });

  openList(): void {
    if (this.disabled() || this.isOpen()) {
      return;
    }
    this.query.set('');
    const selected = this.options().findIndex(option => option.value === this.value());
    this.activeIndex.set(Math.max(0, selected));
    this.isOpen.set(true);
  }

  /** Opens or closes the list from the chevron and keeps typing focus in the combobox. */
  toggleList(): void {
    if (this.disabled()) {
      return;
    }
    const wasOpen = this.isOpen();
    if (wasOpen) {
      this.close();
    } else {
      this.openList();
    }
    const input = this.inputRef()?.nativeElement;
    if (input) {
      input.focus();
      // When closing from the toggle, select all text to prevent concatenation on immediate typing.
      if (wasOpen && input.value) {
        input.select();
      }
    }
  }

  close(): void {
    this.isOpen.set(false);
    this.query.set('');
  }

  onType(text: string): void {
    if (!this.isOpen()) {
      this.openList();
    }
    this.query.set(text);
    this.activeIndex.set(0);
  }

  onKeydown(event: KeyboardEvent): void {
    const count = this.filtered().length;
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        if (!this.isOpen()) {
          this.openList();
        } else if (count > 0) {
          this.activeIndex.update(index => (index + 1) % count);
        }
        break;
      case 'ArrowUp':
        event.preventDefault();
        if (this.isOpen() && count > 0) {
          this.activeIndex.update(index => (index - 1 + count) % count);
        }
        break;
      case 'Enter': {
        const option = this.filtered()[this.activeIndex()];
        if (this.isOpen() && option) {
          event.preventDefault();
          this.pick(option);
        }
        break;
      }
      case 'Escape':
        if (this.isOpen()) {
          event.preventDefault();
          // Closing the list is all this Escape does: a drawer or modal around the picker listens
          // to Escape on the document and would close with the form the user is filling in.
          event.stopPropagation();
          this.close();
        }
        break;
      case 'Tab':
        this.close();
        break;
    }
  }

  pick(option: SearchableSelectOption): void {
    this.close();
    if (option.value !== this.value()) {
      this.valueChange.emit(option.value);
    }
  }

  onDocumentClick(event: MouseEvent): void {
    const target = event.target as Node | null;
    if (this.isOpen() && target && !this.host.nativeElement.contains(target)) {
      this.close();
    }
  }
}
