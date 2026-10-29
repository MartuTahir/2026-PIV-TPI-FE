import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { GenericButton, GenericButtonStyle, GenericSearchField } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import type { GenericIcon } from '../badge-icons/generic-icons';
import { PixelIconComponent } from '../pixel-icon/pixel-icon.component';

/** One icon the picker offers. */
export interface BadgeIconOption {
  /** Code the form saves. */
  code: string;
  /** Name for the search and for a screen reader. */
  label: string;
  /** Pre-rendered art of the system badges; wins over the pixel art. */
  imageUrl?: string;
  /** Pixel art of the simple icons. */
  pixel: GenericIcon;
}

/** Lower case without accents, so «llama» finds «Llama» and «maraton» finds «Maratón». */
function plain(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

/**
 * Icon picker of the badge editor. Once the teacher says what the badge rewards it shows only the
 * icons that fit, with a way to see them all; without that it shows every icon with a search.
 * The panel has a fixed height and scrolls, so it stays the same size however many icons exist.
 */
@Component({
  selector: 'app-badge-icon-picker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [GenericButton, GenericButtonStyle, GenericSearchField, PixelIconComponent, TPipe],
  templateUrl: './badge-icon-picker.component.html',
  styleUrl: './badge-icon-picker.component.css',
})
export class BadgeIconPickerComponent {
  /** Every icon the teacher may use. */
  readonly options = input.required<readonly BadgeIconOption[]>();
  /** Code of the chosen icon, or null. */
  readonly selected = input<string | null>(null);
  /** Codes that fit the chosen reward, best first; empty before a reward is chosen. */
  readonly recommended = input<readonly string[]>([]);

  /** The teacher picked an icon. */
  readonly picked = output<string>();

  /** Back to the recommended icons each time the reward changes. */
  protected readonly showAll = linkedSignal<readonly string[], boolean>({
    source: this.recommended,
    computation: () => false,
  });
  protected readonly query = signal('');

  /** True while only the recommended icons show. */
  protected readonly guided = computed(() => this.recommended().length > 0 && !this.showAll());

  protected readonly visible = computed<readonly BadgeIconOption[]>(() => {
    const all = this.options();
    const recommended = this.recommended();
    if (this.guided()) {
      const fitting = recommended
        .map(code => all.find(option => option.code === code))
        .filter((option): option is BadgeIconOption => option !== undefined);
      // The chosen icon stays in view even when it is not one of the recommended.
      const chosen = all.find(option => option.code === this.selected());
      return chosen && !fitting.includes(chosen) ? [chosen, ...fitting] : fitting;
    }
    const query = plain(this.query().trim());
    const found = query ? all.filter(option => plain(option.label).includes(query)) : all;
    // Recommended first so the useful ones are not buried when the teacher opens the full list.
    const rank = (option: BadgeIconOption): number => {
      const index = recommended.indexOf(option.code);
      return index === -1 ? recommended.length : index;
    };
    return [...found].sort((a, b) => rank(a) - rank(b));
  });

  protected readonly total = computed(() => this.options().length);

  protected toggleAll(): void {
    this.showAll.update(value => !value);
    this.query.set('');
  }
}
