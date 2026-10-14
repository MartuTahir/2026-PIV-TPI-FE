import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  output,
  signal,
} from '@angular/core';

import { GenericButton } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';

/** One option the student can pick at the end of a frame. */
export interface NpcDialogueOption {
  id: string;
  label: string;
}

/** What the character says in one step of the conversation. */
export interface NpcDialogueFrame {
  text: string;
  /** Code snippet shown under the text (trivia questions). */
  code?: string;
  options: NpcDialogueOption[];
}

/** Milliseconds per revealed character of the typewriter effect. */
const TYPE_MS = 22;

/**
 * Conversation box of the hexagonal world's character: types the frame's text out, then shows its
 * options. Clicking the box skips the typing. Only presentation: the page owns the script.
 */
@Component({
  selector: 'app-npc-dialogue',
  imports: [GenericButton, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section
      class="npc-dialogue"
      role="dialog"
      [attr.aria-label]="'npcDialogue.talkWith' | t: { name: speaker() }"
    >
      <header class="npc-dialogue-head">
        <span class="npc-dialogue-avatar" aria-hidden="true">{{ avatar() }}</span>
        <h2 class="npc-dialogue-name title-font">{{ speaker() }}</h2>
        <button type="button" class="npc-dialogue-close" (click)="choose.emit('bye')">
          {{ 'npcDialogue.close' | t }}
        </button>
      </header>
      <button
        type="button"
        class="npc-dialogue-body"
        [attr.aria-label]="frame().text"
        (click)="skipTyping()"
      >
        <p class="npc-dialogue-text" aria-live="polite">{{ shownText() }}</p>
        @if (frame().code && typed()) {
          <pre class="npc-dialogue-code"><code>{{ frame().code }}</code></pre>
        }
      </button>
      @if (typed()) {
        <div class="npc-dialogue-options">
          @for (option of frame().options; track option.id) {
            <generic-button variant="secondary" size="sm" (click)="choose.emit(option.id)">
              {{ option.label }}
            </generic-button>
          }
        </div>
      }
    </section>
  `,
  styles: `
    .npc-dialogue {
      position: absolute;
      left: 50%;
      bottom: 1rem;
      transform: translateX(-50%);
      width: min(40rem, calc(100% - 2rem));
      padding: 0.9rem 1rem;
      border: 2px solid var(--accent-primary);
      border-radius: 0.75rem;
      background: color-mix(in srgb, var(--color-base-100) 9200%, transparent);
      color: var(--text-primary);
      box-shadow: 0 0 24px color-mix(in srgb, var(--accent-primary) 2500%, transparent);
      z-index: 30;
    }

    .npc-dialogue-head {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      margin-bottom: 0.4rem;
    }

    .npc-dialogue-avatar {
      font-size: 1.4rem;
    }

    .npc-dialogue-name {
      flex: 1;
      margin: 0;
      font-size: 1rem;
      color: var(--accent-primary);
    }

    .npc-dialogue-close {
      border: none;
      background: none;
      color: var(--text-secondary);
      cursor: pointer;
      font-size: 0.8rem;
    }

    .npc-dialogue-body {
      display: block;
      width: 100%;
      padding: 0;
      border: none;
      background: none;
      color: inherit;
      text-align: left;
      cursor: pointer;
      font: inherit;
    }

    .npc-dialogue-text {
      min-height: 2.6em;
      margin: 0;
      line-height: 1.35;
    }

    .npc-dialogue-code {
      margin: 0.5rem 0 0;
      padding: 0.5rem 0.75rem;
      border-radius: 0.5rem;
      background: var(--color-base-100);
      color: var(--accent-primary);
      font-size: 0.85rem;
      white-space: pre;
      overflow-x: auto;
    }

    .npc-dialogue-options {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
      margin-top: 0.75rem;
    }
  `,
})
export class NpcDialogueComponent {
  readonly speaker = input.required<string>();
  /** Emoji next to the speaker's name (alien, astronaut, robot...). */
  readonly avatar = input('👽');
  readonly frame = input.required<NpcDialogueFrame>();
  /** Option picked by the student, or 'bye' when they close the box. */
  readonly choose = output<string>();

  private readonly revealed = signal(0);
  protected readonly typed = computed(() => this.revealed() >= this.frame().text.length);
  protected readonly shownText = computed(() => this.frame().text.slice(0, this.revealed()));

  constructor() {
    // Restart the typewriter on every new frame
    effect(onCleanup => {
      const length = this.frame().text.length;
      this.revealed.set(0);
      const timer = setInterval(() => {
        this.revealed.update(n => n + 1);
        if (this.revealed() >= length) clearInterval(timer);
      }, TYPE_MS);
      onCleanup(() => clearInterval(timer));
    });
  }

  protected skipTyping(): void {
    this.revealed.set(this.frame().text.length);
  }
}
