import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { DOCUMENT } from '@angular/common';

import { A11yModule } from '@angular/cdk/a11y';

import { GenericButton, GenericCard, GenericIconButton } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import type { MentorLook } from '../../domain/npc/mentor-look';
import type { NpcCharacter } from '../../domain/npc/npc-dialogue';
import { NpcPortraitComponent } from './npc-portrait.component';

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

/** Option that continues the talk ("Seguir"); Enter picks it. */
const NEXT_OPTION = 'next';

/** Gives each dialogue its own title id. */
let nextDialogueId = 0;

/**
 * Conversation with the hexagonal world's character: types the frame's text out, then shows its
 * options. Clicking the text skips the typing. Only presentation: the page owns the script.
 *
 * It looks like the small kit modal (kit card, title and close button) but sits at the bottom of
 * the world without a backdrop, so the student keeps seeing their avatar talking to the character:
 * GenericModal is always centred and blurs the scene. The focus moves in, is trapped while it is
 * open and goes back on close; Escape belongs to the page.
 *
 * Enter moves the talk on without the mouse (T-69.1): it finishes the typing, then picks "next".
 * When the line ends in a choice, Tab reaches the options first and Enter picks the focused one.
 */
@Component({
  selector: 'app-npc-dialogue',
  imports: [A11yModule, GenericButton, GenericCard, GenericIconButton, NpcPortraitComponent, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.enter)': 'onEnter($event)', '(keydown.tab)': 'onTab($event)' },
  template: `
    <section
      #box
      class="npc-dialogue"
      role="dialog"
      aria-modal="true"
      tabindex="-1"
      cdkTrapFocus
      [attr.aria-labelledby]="titleId"
    >
      <app-npc-portrait
        class="npc-dialogue-portrait"
        [character]="character()"
        [look]="look()"
        [biome]="biome()"
        [fallbackEmoji]="avatar()"
      />
      <generic-card padding="md">
        <header class="npc-dialogue-head">
          <h2 class="npc-dialogue-name" [id]="titleId">
            {{ speaker() }}
          </h2>
          <button
            type="button"
            genericIconButton
            size="sm"
            class="npc-dialogue-close"
            [attr.aria-label]="'common.actions.close' | t"
            (click)="choose.emit('bye')"
          >
            <svg class="npc-dialogue-close-icon" viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="M18 6 6 18M6 6l12 12"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
              />
            </svg>
          </button>
        </header>
        <div class="npc-dialogue-content">
          <div class="npc-dialogue-main">
            <!-- The text itself is the control that skips the typing, as before. -->
            <button
              type="button"
              class="npc-dialogue-body"
              [attr.aria-label]="frame().text"
              (click)="skipTyping()"
            >
              <p class="npc-dialogue-text" aria-live="polite">{{ shownText() }}</p>
            </button>
            @if (frame().code && typed()) {
              <pre class="npc-dialogue-code"><code>{{ frame().code }}</code></pre>
            }
          </div>
          @if (typed()) {
            <div class="npc-dialogue-options">
              @for (option of visibleOptions(); track option.id) {
                <generic-button variant="secondary" size="sm" (click)="pick(option.id)">
                  {{ option.label }}
                </generic-button>
              }
            </div>
          }
        </div>
      </generic-card>
    </section>
  `,
  styles: `
    .npc-dialogue {
      position: absolute;
      left: 50%;
      bottom: 1.5rem;
      transform: translateX(-50%);
      /* Grows sideways, never upwards: wide lines keep the box low so the characters stay visible. */
      width: min(48rem, calc(100% - 2rem));
      border-radius: var(--radius-card);
      box-shadow: var(--shadow-card);
      z-index: 30;
      overflow: visible;
    }

    .npc-dialogue :host,
    .npc-dialogue generic-card {
      display: block;
      overflow: visible;
    }

    .npc-dialogue:focus-visible {
      outline: 2px solid var(--accent-primary-fill);
      outline-offset: 2px;
    }

    .npc-dialogue-portrait {
      position: absolute;
      left: -1.75rem;
      top: -1.5rem;
      width: 5rem;
      height: 5rem;
      z-index: 2;
    }

    .npc-dialogue-head {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      margin-bottom: var(--space-3);
      padding-bottom: var(--space-2);
      padding-left: 3.5rem;
      border-bottom: 1px solid color-mix(in srgb, var(--tpi-text) 10%, transparent);
    }

    .npc-dialogue-name {
      flex: 1;
      margin: 0;
      font-size: var(--fs-body);
      font-weight: 700;
      line-height: 1.4;
      color: var(--accent-primary);
    }

    .npc-dialogue-close-icon {
      width: 14px;
      height: 14px;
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

    .npc-dialogue-body:focus-visible {
      outline: 2px solid var(--accent-primary-fill);
      outline-offset: 2px;
    }

    /* Text on the left, options on the right: the height stays at a few lines. */
    .npc-dialogue-content {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: var(--space-3);
    }

    /* Never taller than a third of the screen: long text or code scrolls inside. */
    .npc-dialogue-main {
      max-height: 35vh;
      overflow-y: auto;
    }

    .npc-dialogue-text {
      margin: 0;
      font-size: var(--fs-body);
      line-height: 1.55;
      color: var(--tpi-text);
    }

    .npc-dialogue-code {
      margin: var(--space-2) 0 0;
      padding: var(--space-2) var(--space-3);
      border-radius: var(--radius-control);
      background: var(--bg-surface-alt);
      font-family: var(--font-mono);
      font-size: var(--fs-small);
      white-space: pre;
      overflow-x: auto;
    }

    .npc-dialogue-options {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
      justify-content: flex-end;
    }

    @media (width >= 48rem) {
      .npc-dialogue-content {
        grid-template-columns: minmax(0, 1fr) auto;
        align-items: center;
      }

      .npc-dialogue-options {
        flex-direction: column;
        align-items: flex-end;
      }

      .npc-dialogue-options generic-button {
        align-self: flex-end;
      }
    }
  `,
})
export class NpcDialogueComponent {
  readonly speaker = input.required<string>();
  /** Character object being spoken to, for rendering its portrait. */
  readonly character = input<NpcCharacter | null>(null);
  /** Course mentor look when talking to the librarian. */
  readonly look = input<MentorLook | null>(null);
  /** Biome of the active world (snow, meadow, pirate, etc.) */
  readonly biome = input<string | null>(null);
  /** Emoji next to the speaker's name (alien, astronaut, robot...). */
  readonly avatar = input('👽');
  readonly frame = input.required<NpcDialogueFrame>();
  /** Option picked by the student, or 'bye' when they close the box. */
  readonly choose = output<string>();

  protected readonly titleId = `npc-dialogue-title-${nextDialogueId++}`;

  private readonly box = viewChild.required<ElementRef<HTMLElement>>('box');
  private readonly document = inject(DOCUMENT);

  private readonly revealed = signal(0);
  protected readonly typed = computed(() => this.revealed() >= this.frame().text.length);
  protected readonly shownText = computed(() => this.frame().text.slice(0, this.revealed()));
  protected readonly visibleOptions = computed(() =>
    this.frame().options.filter(option => option.id !== 'bye'),
  );

  constructor() {
    // Take the focus on open and give it back on close (keyboard and screen reader users).
    const active = this.document.activeElement;
    const returnTo = active instanceof HTMLElement && active !== this.document.body ? active : null;
    afterNextRender(() => this.box().nativeElement.focus());
    inject(DestroyRef).onDestroy(() => {
      if (returnTo?.isConnected) returnTo.focus();
    });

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

  /**
   * Enter continues the talk: the first press shows the whole line, the next one picks "next",
   * or the only option when there is just one (like "Chau"): there is nothing to decide. With two
   * or more options and no "next" it does nothing, so a stray Enter never picks "go to the quiz".
   * On a link or a button Enter belongs to that control (an option or the close button), except
   * on the text itself, which is a button only to skip the typing. Held keys do not repeat, so
   * one press never skips a line the student has not read.
   */
  protected onEnter(event: Event): void {
    const e = event as KeyboardEvent;
    const target = e.target instanceof HTMLElement ? e.target : null;
    const onText = target?.classList.contains('npc-dialogue-body') ?? false;
    const onControl = target?.tagName === 'A' || target?.tagName === 'BUTTON';
    if (e.repeat || (onControl && !onText)) return;
    if (!this.typed()) {
      e.preventDefault();
      this.skipTyping();
      return;
    }
    const options = this.frame().options;
    const id = options.some(option => option.id === NEXT_OPTION)
      ? NEXT_OPTION
      : options.length === 1
        ? options[0].id
        : null;
    if (id) {
      e.preventDefault();
      this.pick(id);
    }
  }

  /**
   * With the options on screen, Tab from the box or the text goes straight to the first option
   * instead of the close button; from there Tab, Shift+Tab and Enter work as usual (T-69.1).
   * Nothing is focused on its own, so a stray Enter never picks "go to the quiz".
   */
  protected onTab(event: Event): void {
    const e = event as KeyboardEvent;
    if (e.shiftKey || !this.typed()) return;
    const box = this.box().nativeElement;
    const from = e.target instanceof HTMLElement ? e.target : null;
    if (from !== box && !from?.classList.contains('npc-dialogue-body')) return;
    const first = box.querySelector<HTMLElement>('.npc-dialogue-options button');
    if (!first) return;
    e.preventDefault();
    first.focus();
  }

  /**
   * Picks an option. The picked button disappears with the next line, so the focus goes back to
   * the box first: otherwise it would fall out of the dialogue and Tab and Enter would stop working.
   */
  protected pick(id: string): void {
    this.box().nativeElement.focus();
    this.choose.emit(id);
  }
}
