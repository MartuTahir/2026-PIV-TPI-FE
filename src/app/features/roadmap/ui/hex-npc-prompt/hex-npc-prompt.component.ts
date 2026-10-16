import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { GenericButton } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';

/**
 * Talk prompt of the moon alien: floats over the world when a character is in talking range.
 * Only presentation: the page owns who is near and what talking opens.
 */
@Component({
  selector: 'app-hex-npc-prompt',
  imports: [GenericButton, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <aside class="npc-prompt" aria-live="polite">
      <span class="npc-prompt-icon" aria-hidden="true">{{ emoji() }}</span>
      <p class="npc-prompt-text">
        {{ 'hexWorld.promptPress' | t }}
        <kbd class="npc-prompt-key">E</kbd>
        {{ 'hexWorld.promptTalkTo' | t: { name: characterName() } }}
      </p>
      <generic-button variant="primary" size="sm" (click)="talk.emit()">
        {{ 'hexWorld.talk' | t }}
      </generic-button>
    </aside>
  `,
  styles: `
    .npc-prompt {
      position: absolute;
      bottom: 5rem;
      left: 50%;
      z-index: 30;
      display: flex;
      align-items: center;
      gap: 0.875rem;
      padding: 0.75rem 1.25rem;
      border: 2px solid color-mix(in srgb, var(--accent-primary) 8000%, transparent);
      border-radius: 1rem;
      background: color-mix(in srgb, var(--tpi-bg) 9500%, transparent);
      box-shadow: var(--shadow-card);
      color: var(--tpi-text);
      transform: translateX(-50%);
    }
    .npc-prompt-icon {
      font-size: 1.75rem;
    }
    .npc-prompt-text {
      margin: 0;
      font-size: 0.875rem;
    }
    .npc-prompt-key {
      padding: 0.1rem 0.4rem;
      border: 1px solid var(--accent-primary);
      border-radius: 0.25rem;
      font-family: var(--font-ui);
      color: var(--accent-primary);
    }
  `,
})
export class HexNpcPromptComponent {
  /** Emoji of the nearby character. */
  readonly emoji = input.required<string>();

  /** Already translated name of the nearby character. */
  readonly characterName = input.required<string>();

  /** Emits when the student asks to talk. */
  readonly talk = output<void>();
}
