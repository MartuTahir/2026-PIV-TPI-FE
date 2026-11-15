import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  model,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';

import { GenericCombobox, type GenericComboboxOption } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { PersonSearch, type Person } from '../../data-access/person-search';
import type { PrivacyScope } from '../../data-access/privacy.models';

/** Letters before the search starts: fewer would list half the institution. */
const MIN_CHARS = 2;
const DEBOUNCE_MS = 250;

/**
 * Picks a person of the institution by name, e-mail or legajo, with suggestions while typing; the
 * list shows who each one is (name, e-mail, legajo and role), so nobody types an id. With
 * \`multiple\` it adds one person at a time and empties itself (the parent keeps the list).
 */
@Component({
  selector: 'app-person-picker',
  standalone: true,
  imports: [GenericCombobox, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="picker">
      @for (round of [round()]; track round) {
        <generic-combobox
          [label]="label()"
          [options]="options()"
          [value]="value()"
          [searchable]="true"
          [fullWidth]="true"
          [disabled]="disabled()"
          [searchPlaceholder]="'privacy.people.placeholder' | t"
          [emptyLabel]="emptyText()"
          (valueChange)="pick($event)"
        />
      }
      @if (error()) {
        <p class="error" role="alert">{{ error() }}</p>
      } @else if (hint()) {
        <p class="hint">{{ hint() }}</p>
      }
    </div>
  `,
  styleUrl: './person-picker.component.css',
})
export class PersonPickerComponent {
  private readonly search = inject(PersonSearch);
  private readonly i18n = inject(I18nPort);

  readonly scope = input<PrivacyScope | 'staff'>('admin');
  readonly label = input.required<string>();
  readonly hint = input('');
  readonly error = input('');
  readonly disabled = input(false);
  /** Adds people one by one instead of holding a single choice. */
  readonly multiple = input(false);
  /** The id of the chosen person. */
  readonly value = model('');
  /** The person just chosen, with everything the parent may show about them. */
  readonly picked = output<Person>();

  private readonly combobox = viewChild(GenericCombobox);
  private readonly found = signal<readonly Person[]>([]);
  private readonly chosen = signal<Person | null>(null);
  private readonly searched = signal(false);
  /** The search itself failed: the list says so instead of "nobody found". */
  private readonly failed = signal(false);
  /** A new round builds a fresh combobox: the next person starts from an empty search. */
  protected readonly round = signal(0);

  protected readonly options = computed<GenericComboboxOption[]>(() => {
    this.i18n.lang();
    const people = [...this.found()];
    const chosen = this.chosen();
    if (!this.multiple() && chosen && !people.some(person => person.id === chosen.id)) {
      people.unshift(chosen);
    }
    return people.map(person => ({
      value: person.id,
      label: person.name,
      description: [
        person.email,
        person.legajo ? this.i18n.t('privacy.people.legajo', { legajo: person.legajo }) : '',
        this.roleName(person.role),
      ]
        .filter(Boolean)
        .join(' · '),
    }));
  });

  protected readonly emptyText = computed(() => {
    this.i18n.lang();
    if (this.failed()) return this.i18n.t('privacy.people.failed');
    return this.i18n.t(this.searched() ? 'privacy.people.none' : 'privacy.people.typeMore');
  });

  constructor() {
    effect(onCleanup => {
      const query = this.combobox()?.query().trim() ?? '';
      if (query.length < MIN_CHARS) {
        untracked(() => {
          this.found.set([]);
          this.searched.set(false);
        });
        return;
      }
      const timer = setTimeout(() => {
        this.search.search(this.scope(), query).subscribe({
          next: people => {
            this.found.set(people);
            this.failed.set(false);
            this.searched.set(true);
          },
          error: () => {
            this.found.set([]);
            this.failed.set(true);
            this.searched.set(true);
          },
        });
      }, DEBOUNCE_MS);
      onCleanup(() => clearTimeout(timer));
    });
  }

  private roleName(role: string): string {
    if (!role) return '';
    const key = `privacy.people.roles.${role}`;
    const text = this.i18n.t(key);
    return text === key ? role : text;
  }

  protected pick(id: string): void {
    const person = this.found().find(item => item.id === id) ?? this.chosen();
    if (person?.id !== id) {
      this.value.set(id);
      return;
    }
    this.chosen.set(person);
    this.picked.emit(person);
    if (this.multiple()) {
      // The next person starts from an empty search.
      this.value.set('');
      this.found.set([]);
      this.round.update(n => n + 1);
    } else {
      this.value.set(id);
    }
  }
}
