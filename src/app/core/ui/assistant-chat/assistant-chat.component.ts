import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  model,
  output,
  signal,
  viewChild,
} from '@angular/core';

import {
  GenericButtonStyle,
  GenericIcon,
  GenericIconButton,
  GenericSegmented,
  GenericSegmentedOption,
  GenericTooltip,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../i18n';
import {
  BUBBLE_MARGIN,
  BUBBLE_SIZE,
  BubbleEdge,
  PANEL_GAP,
  PanelSide,
  clampBottom,
  loadBubbleBottom,
  loadBubbleEdge,
  panelSide as choosePanelSide,
  rootScale,
  saveBubbleBottom,
  saveBubbleEdge,
} from './bubble/agent-chat-bubble';
import { BubbleDragController } from './bubble/agent-chat-bubble-drag';
import { AssistantChatBodyComponent } from './assistant-chat-body.component';
import {
  AssistantChatMessage,
  AssistantChatNotice,
  AssistantChatTarget,
} from './assistant-chat.models';

let nextId = 0;

/** How far one Alt + Up / Down key press moves the bubble, in px at the default font size. */
const KEYBOARD_STEP = 48;

/**
 * Floating, non-modal chat with one or more targets (the course agent, the help bot): a round
 * launcher at the bottom right and a panel the person keeps open while reading the page. It is
 * presentational: the caller owns the conversation, the sending and the failures, and passes
 * them down.
 *
 * The bubble moves like the course agent's: dragged along either edge of the screen (the place is
 * shared with it, so the one on screen is always where the person left it), or with Alt + arrows.
 * It cannot be hidden: nothing here would bring it back.
 *
 * The selector between targets appears only when more than one is given, so a view that offers a
 * single target shows a plain chat.
 */
@Component({
  selector: 'app-assistant-chat',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(keydown.escape)': 'close()', '(window:resize)': 'onResize()' },
  imports: [
    GenericButtonStyle,
    GenericIcon,
    GenericIconButton,
    GenericSegmented,
    GenericTooltip,
    AssistantChatBodyComponent,
    TPipe,
  ],
  templateUrl: './assistant-chat.component.html',
  styleUrl: './assistant-chat.component.css',
})
export class AssistantChatComponent {
  readonly targets = input.required<readonly AssistantChatTarget[]>();
  /** Id of the target the person is talking to (two-way). */
  readonly activeId = model.required<string>();
  /** Whether the panel is open (two-way). */
  readonly open = model(false);
  /** The log of the active target. */
  readonly messages = input<readonly AssistantChatMessage[]>([]);
  /** The question on its way: shown at the end of the log until it is answered. */
  readonly pending = input<string | null>(null);
  readonly sending = input(false);
  readonly notice = input<AssistantChatNotice | null>(null);
  /** The text being written for the active target (two-way). */
  readonly draft = model('');
  /** A question was sent: from the button, the Enter key or an example. */
  readonly send = output<void>();

  private readonly body = viewChild(AssistantChatBodyComponent);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  /** Root font size over 16: the stylesheet sizes the bubble in rem, so the geometry follows it. */
  private readonly scale = signal(rootScale());
  protected readonly bubbleSize = computed(() => BUBBLE_SIZE * this.scale());
  /** Distance of the bubble from the bottom edge once moved; `null` = default. */
  readonly bubbleBottom = signal<number | null>(this.storedBottom());
  /** The side of the screen the bubble sits on; everything else mirrors it. */
  readonly bubbleEdge = signal<BubbleEdge>(loadBubbleEdge());
  /** Where the panel opens, so it never overlaps the bubble nor runs off the screen. */
  readonly panelSide = signal<PanelSide>('above');
  readonly drag = new BubbleDragController({
    scale: (): number => this.scale(),
    bubbleSize: (): number => this.bubbleSize(),
    afterRender: (fn: () => void): void => this.afterRender(fn),
    drop: (bottom: number, edge: BubbleEdge): void => this.placeBubble(bottom, edge),
    dropped: (): void => {
      if (this.open()) this.afterRender(() => this.body()?.focusComposer());
    },
    closePanel: (): void => this.open.set(false),
  });
  private resizeFrame = 0;

  readonly panelId = `assistant-chat-panel-${++nextId}`;
  readonly titleId = `${this.panelId}-title`;

  /** The active target; the first one if the id matches none. */
  readonly active = computed(() => {
    const targets = this.targets();
    return targets.find(target => target.id === this.activeId()) ?? targets[0];
  });
  readonly hasSelector = computed(() => this.targets().length > 1);
  readonly options = computed<GenericSegmentedOption[]>(() =>
    this.targets().map(target => ({
      value: target.id,
      label: target.label,
      disabled: !target.available,
    })),
  );
  /** Why the other targets cannot be picked, when some of them cannot. */
  readonly unavailableNotes = computed(() =>
    this.targets()
      .filter(target => !target.available && target.unavailableReason)
      .map(target => `${target.label}: ${target.unavailableReason}`),
  );

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      cancelAnimationFrame(this.resizeFrame);
      this.drag.destroy();
    });
  }

  select(id: string): void {
    if (id === this.activeId()) return;
    this.activeId.set(id);
    this.afterRender(() => this.body()?.focusComposer());
  }

  toggle(event: MouseEvent): void {
    if (this.drag.consumeClick(event)) return;
    if (this.open()) {
      this.close(event);
      return;
    }
    this.updatePanelSide();
    this.open.set(true);
    this.afterRender(() => this.body()?.focusComposer());
  }

  /** The scale is measured again at every press, as the font size may have changed since. */
  onBubblePointerDown(event: PointerEvent): void {
    this.scale.set(rootScale());
    this.drag.pointerDown(event);
  }

  /** Alt + arrows move the bubble without a pointer: up/down by a step, left/right to the other edge. */
  onBubbleKeydown(event: KeyboardEvent): void {
    if (!event.altKey || event.ctrlKey || event.metaKey) return;
    const bubble = event.currentTarget as HTMLElement;
    const rest = window.innerHeight - bubble.getBoundingClientRect().bottom;
    let bottom = rest;
    let edge = this.bubbleEdge();
    switch (event.key) {
      case 'ArrowUp':
        bottom = rest + KEYBOARD_STEP * this.scale();
        break;
      case 'ArrowDown':
        bottom = rest - KEYBOARD_STEP * this.scale();
        break;
      case 'ArrowLeft':
        edge = 'left';
        break;
      case 'ArrowRight':
        edge = 'right';
        break;
      default:
        return;
    }
    // Alt + Left / Right would otherwise go back / forward in the history.
    event.preventDefault();
    this.placeBubble(clampBottom(bottom, window.innerHeight, this.bubbleSize()), edge);
  }

  /** Once per frame, so dragging the window edge does not recalculate styles on every event. */
  onResize(): void {
    if (this.resizeFrame) return;
    this.resizeFrame = requestAnimationFrame(() => {
      this.resizeFrame = 0;
      this.scale.set(rootScale());
      const bottom = this.bubbleBottom();
      if (bottom !== null) {
        this.bubbleBottom.set(clampBottom(bottom, window.innerHeight, this.bubbleSize()));
      }
      if (this.open()) this.updatePanelSide();
    });
  }

  private placeBubble(bottom: number, edge: BubbleEdge): void {
    this.bubbleBottom.set(bottom);
    this.bubbleEdge.set(edge);
    saveBubbleBottom(bottom);
    saveBubbleEdge(edge);
    if (this.open()) this.updatePanelSide(bottom);
  }

  private storedBottom(): number | null {
    const stored = loadBubbleBottom();
    return stored === null
      ? null
      : clampBottom(stored, window.innerHeight, BUBBLE_SIZE * this.scale());
  }

  /** Chooses the side of the bubble with room for the panel, from where the bubble really is. */
  private updatePanelSide(restBottom?: number): void {
    const bubble = this.query<HTMLElement>('.assistant-chat-launcher');
    if (!bubble) return;
    const floor = this.bottomFloor();
    const top =
      restBottom === undefined
        ? bubble.getBoundingClientRect().top
        : window.innerHeight - Math.max(restBottom, floor) - this.bubbleSize();
    const spaceAbove = top - PANEL_GAP - BUBBLE_MARGIN;
    const spaceBelow = window.innerHeight - (top + this.bubbleSize()) - PANEL_GAP - floor;
    this.panelSide.set(choosePanelSide(spaceAbove, spaceBelow));
  }

  /** The lowest the panel may reach, as the stylesheet resolved it (screen margin plus bottom nav). */
  private bottomFloor(): number {
    const container = this.query<HTMLElement>('.assistant-chat');
    const floor = container
      ? parseFloat(getComputedStyle(container).getPropertyValue('--assistant-chat-floor'))
      : Number.NaN;
    return Number.isFinite(floor) ? floor : BUBBLE_MARGIN;
  }

  /**
   * Closes the panel. By keyboard the focus goes back to the launcher; after a pointer click it
   * does not, because the launcher's tooltip also opens on focus and would pop up on its own.
   */
  close(event?: MouseEvent): void {
    if (!this.open()) return;
    this.open.set(false);
    if (event && event.detail > 0) {
      this.query<HTMLElement>('.assistant-chat-launcher')?.blur();
      return;
    }
    this.afterRender(() => this.query<HTMLElement>('.assistant-chat-launcher')?.focus());
  }

  private afterRender(fn: () => void): void {
    afterNextRender(fn, { injector: this.injector });
  }

  private query<T extends Element>(selector: string): T | null {
    return this.host.nativeElement.querySelector<T>(selector);
  }
}
