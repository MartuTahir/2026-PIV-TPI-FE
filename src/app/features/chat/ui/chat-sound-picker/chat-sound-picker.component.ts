import { ChangeDetectionStrategy, Component, input, model, output } from '@angular/core';

import { GenericButtonStyle } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import {
  CHAT_SOUNDBOARD_SOUNDS,
  type ChatSoundboardSound,
} from '../../data-access/chat-soundboard.catalog';

/**
 * Soundboard picker for chat. Shows PanelChat sounds in a compact inline grid and emits the selected
 * sound id so the chat can send it as an ephemeral effect.
 */
@Component({
  selector: 'app-chat-sound-picker',
  standalone: true,
  imports: [GenericButtonStyle, TPipe],
  template: `
    <button
      genericButton
      variant="ghost"
      iconOnly
      type="button"
      class="tpi-btn-icon sound-trigger"
      [disabled]="disabled()"
      [attr.aria-label]="'chat.soundboard.trigger' | t"
      [attr.title]="'chat.soundboard.trigger' | t"
      [attr.aria-expanded]="open()"
      (click)="toggle()"
    >
      <svg viewBox="0 0 24 24" class="sound-icon" focusable="false" aria-hidden="true">
        <path
          d="M14 4.5v15l-4.5-4H6a1 1 0 0 1-1-1v-5a1 1 0 0 1 1-1h3.5L14 4.5Z"
          fill="currentColor"
        />
        <path
          d="M17 9.2a3.8 3.8 0 0 1 0 5.6M19.5 7a7 7 0 0 1 0 10"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linecap="round"
        />
      </svg>
    </button>

    @if (open()) {
      <div class="picker" [attr.aria-label]="'chat.soundboard.panel' | t">
        <div class="grid" role="list">
          @for (sound of sounds; track sound.id) {
            <button
              genericButton
              variant="quiet"
              size="sm"
              type="button"
              class="sound"
              (click)="pick(sound)"
            >
              <span class="sound-label">{{ sound.label }}</span>
            </button>
          }
        </div>
      </div>
    }
  `,
  styleUrl: './chat-sound-picker.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatSoundPickerComponent {
  readonly disabled = input(false);
  readonly open = model(false);
  readonly soundSelected = output<string>();

  protected readonly sounds: readonly ChatSoundboardSound[] = CHAT_SOUNDBOARD_SOUNDS;

  protected toggle(): void {
    if (this.disabled()) return;
    this.open.update(value => !value);
  }

  protected pick(sound: ChatSoundboardSound): void {
    this.soundSelected.emit(sound.id);
    this.open.set(false);
  }
}
