import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';

import {
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericEmptyState,
  GenericIcon,
  GenericIconButton,
  GenericTextarea,
  GenericTooltip,
} from '@2026-p4-fe/ui';

import { errorDetail, errorStatus } from '../../../../core/http/user-error-message';
import { TPipe } from '../../../../core/i18n';
import { stripInlineCitations } from '../../../../shared/agent/agent.models';
import { AgentSourcesComponent } from '../../../../shared/ui/agent-sources/agent-sources.component';
import { AGENT_CHAT_MAX_LENGTH, AgentChatMessage } from '../../data-access/agent-chat.models';
import { AgentChatService } from '../../data-access/agent-chat.service';
import {
  BUBBLE_MARGIN,
  BUBBLE_SIZE,
  HIDE_TARGET_OFFSET,
  HIDE_TARGET_SIZE,
  BubbleEdge,
  PANEL_GAP,
  PanelSide,
  clampBottom,
  hideTargetCenter,
  isOverHideTarget,
  loadBubbleBottom,
  loadBubbleEdge,
  panelSide as choosePanelSide,
  passedDragThreshold,
  rootScale,
  Point,
  saveBubbleBottom,
  saveBubbleEdge,
  snapEdge,
} from './agent-chat-bubble';
import {
  animateDrop,
  TOOLTIP_RELEASE_MS,
  animateHide,
  beginDragMotion,
  moveBubble,
  resetMotion,
} from './agent-chat-bubble-motion';
import { AgentChatBubbleService } from './agent-chat-bubble.service';
import { AgentChatState, agentChatFailure } from './course-agent-chat.state';

let nextId = 0;

/** How long a drop waits for the click it may be followed by before giving up on it. */
const SWALLOW_CLICK_MS = 250;

/** How far one Alt + Up / Down key press moves the bubble, in px at the default font size. */
const KEYBOARD_STEP = 48;

/**
 * Private chat of the student with the course agent: a launcher at the bottom right and a
 * non-modal panel, so the student keeps reading the material next to it. It only shows when the
 * server says the chat is available; any other answer leaves the page as it was.
 */
@Component({
  selector: 'app-course-agent-chat',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(keydown.escape)': 'close()', '(window:resize)': 'onResize()' },
  imports: [
    RouterLink,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericEmptyState,
    GenericIcon,
    GenericIconButton,
    GenericTextarea,
    GenericTooltip,
    TPipe,
    AgentSourcesComponent,
  ],
  templateUrl: './course-agent-chat.component.html',
  styleUrl: './course-agent-chat.component.css',
})
export class CourseAgentChatComponent {
  readonly cohortId = input.required<string>();

  private readonly service = inject(AgentChatService);
  private readonly bubble = inject(AgentChatBubbleService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly maxLength = AGENT_CHAT_MAX_LENGTH;
  /** Sizes of the bubble and its hide target: the stylesheet takes them from here, so they agree. */
  private readonly scale = signal(rootScale());
  protected readonly bubbleSize = computed(() => BUBBLE_SIZE * this.scale());
  protected readonly targetSize = computed(() => HIDE_TARGET_SIZE * this.scale());
  protected readonly targetOffset = computed(() => HIDE_TARGET_OFFSET * this.scale());
  readonly panelId = `agent-chat-panel-${++nextId}`;
  readonly titleId = `${this.panelId}-title`;

  readonly state = new AgentChatState();
  // error-toast-exempt: the widget just does not show when its chat cannot be read.
  readonly chat = this.service.chat(() => this.cohortId());
  /** The server answered 403: this person is not an active student of the course. */
  private readonly forbidden = signal(false);
  /** The question on its way; a change of course drops it, so its answer never lands in another. */
  private inFlight: Subscription | undefined;

  /** Distance of the bubble from the bottom edge once the student moved it; `null` = default. */
  readonly bubbleBottom = signal<number | null>(this.storedBottom());
  /** The side of the screen the bubble sits on; everything else mirrors it. */
  readonly bubbleEdge = signal<BubbleEdge>(loadBubbleEdge());
  /** Where the panel opens, so it never overlaps the bubble nor runs off the screen. */
  readonly panelSide = signal<PanelSide>('above');
  /** The bubble is being dragged, and by how much from where it was picked up. */
  readonly dragging = signal(false);
  /**
   * The launcher's tooltip stays off from the moment the bubble is picked up until the pointer has
   * really left it: while a pointer is captured the browser still counts it over the bubble, so
   * enabling the tooltip on drop would flash it where the bubble is no longer.
   */
  readonly suppressTooltip = signal(false);
  /** The dragged bubble is over the hide target. */
  readonly overHideTarget = signal(false);
  /** The press in progress: where it started and the bubble's center and distance from the bottom. */
  private press: {
    pointerId: number;
    bubble: HTMLElement;
    from: Point;
    center: Point;
    bottom: number;
  } | null = null;
  /** How far the pointer is from where it was pressed. Plain field: it changes on every move. */
  private offset: Point = { x: 0, y: 0 };
  private tooltipTimer: ReturnType<typeof setTimeout> | undefined;
  /** When the first, easing-in move of a drag is over and the bubble follows with no delay. */
  private settledAt = 0;
  /** A drag ends in a click event that must not open or close the panel. */
  private swallowClick = false;
  /** Stops the drop or hide animation in progress, so it never touches a stale element. */
  private cancelMotion: (() => void) | undefined;
  private resizeFrame = 0;
  private swallowTimer: ReturnType<typeof setTimeout> | undefined;

  /** The course has an agent this student can use, whether or not they hid its bubble. */
  private readonly available = computed(
    () => !this.forbidden() && this.chat.value()?.available === true,
  );
  readonly visible = computed(() => this.available() && !this.bubble.hidden());
  readonly creditsLink = computed(() => ['/courses', this.cohortId(), 'my-ai-credits']);

  constructor() {
    this.destroyRef.onDestroy(() => {
      clearTimeout(this.tooltipTimer);
      clearTimeout(this.swallowTimer);
      cancelAnimationFrame(this.resizeFrame);
      this.cancelMotion?.();
      this.bubble.available.set(false);
    });
    effect(() => this.bubble.available.set(this.available()));
    effect(() => {
      this.cohortId();
      untracked(() => {
        this.inFlight?.unsubscribe();
        this.state.reset();
        this.forbidden.set(false);
      });
    });
    effect(() => {
      const chat = this.chat.value();
      if (chat) untracked(() => this.state.load(chat));
    });
  }

  /**
   * Messages as they are shown: agent answers without the inline source references their sources
   * already show. Cleaned once per change of the history, not on every render.
   */
  readonly shownMessages = computed<readonly AgentChatMessage[]>(() =>
    this.state
      .messages()
      .map(message =>
        message.role === 'agent'
          ? { ...message, text: stripInlineCitations(message.text, message.citations) }
          : message,
      ),
  );

  toggle(event?: MouseEvent): void {
    // Only a pointer click (detail > 0) can be the one that follows a drop; a keyboard one never is.
    if (this.swallowClick && (event?.detail ?? 0) > 0) {
      this.swallowClick = false;
      clearTimeout(this.swallowTimer);
      return;
    }
    if (this.state.open()) this.close(event);
    else this.openPanel();
  }

  openPanel(): void {
    this.updatePanelSide();
    this.state.open.set(true);
    afterNextRender(
      () => {
        this.scrollToEnd();
        this.focusComposerOrLog();
      },
      { injector: this.injector },
    );
  }

  /**
   * Closes the panel. By keyboard the focus goes back to the launcher; after a pointer click it
   * does not: the launcher's tooltip also opens on focus, so it would pop up on its own.
   */
  close(event?: MouseEvent): void {
    if (!this.state.open()) return;
    this.state.open.set(false);
    if (event && event.detail > 0) {
      this.query<HTMLElement>('.agent-chat-launcher')?.blur();
      return;
    }
    afterNextRender(() => this.query<HTMLElement>('.agent-chat-launcher')?.focus(), {
      injector: this.injector,
    });
  }

  /** Starts tracking a press on the bubble; it becomes a drag once the pointer travels enough. */
  onBubblePointerDown(event: PointerEvent): void {
    // A second finger must not take over a press in progress.
    if (event.button !== 0 || this.press) return;
    this.cancelMotion?.();
    this.cancelMotion = undefined;
    this.scale.set(rootScale());
    const bubble = event.currentTarget as HTMLElement;
    const rect = bubble.getBoundingClientRect();
    this.press = {
      pointerId: event.pointerId,
      bubble,
      from: { x: event.clientX, y: event.clientY },
      center: { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 },
      bottom: window.innerHeight - rect.bottom,
    };
    bubble.setPointerCapture?.(event.pointerId);
  }

  onBubblePointerMove(event: PointerEvent): void {
    const press = this.press;
    if (press?.pointerId !== event.pointerId) return;
    const at = { x: event.clientX, y: event.clientY };
    if (!this.dragging()) {
      if (!passedDragThreshold(press.from, at)) return;
      this.dragging.set(true);
      clearTimeout(this.tooltipTimer);
      this.suppressTooltip.set(true);
      this.settledAt = beginDragMotion(press.bubble);
      // The panel is anchored to the bubble: it stays open but out of sight while it moves.
    }
    const offset = { x: at.x - press.from.x, y: at.y - press.from.y };
    this.offset = offset;
    moveBubble(press.bubble, offset, this.settledAt);
    const center = { x: press.center.x + offset.x, y: press.center.y + offset.y };
    this.overHideTarget.set(
      isOverHideTarget(
        center,
        hideTargetCenter(window.innerWidth, window.innerHeight, this.scale()),
        this.scale(),
      ),
    );
  }

  onBubblePointerUp(event: PointerEvent): void {
    const press = this.press;
    if (press?.pointerId !== event.pointerId) return;
    // Read before the capture is released: losing it ends the press and clears the offset.
    const offset = this.offset;
    (event.currentTarget as HTMLElement).releasePointerCapture?.(event.pointerId);
    if (!this.dragging()) {
      this.endPress();
      return;
    }
    const dropped = { x: press.center.x + offset.x, y: press.center.y + offset.y };
    // The click that follows a drag must not toggle the panel.
    this.swallowClick = true;
    // Gone with that click; the timer covers a browser that sends none (released off the bubble).
    clearTimeout(this.swallowTimer);
    this.swallowTimer = setTimeout(() => (this.swallowClick = false), SWALLOW_CLICK_MS);
    press.bubble.blur();
    const hide = this.overHideTarget();
    if (hide) {
      this.endPress();
      this.state.open.set(false);
      this.cancelMotion = animateHide(press.bubble, offset, () => this.bubble.hide());
      return;
    }
    // Dropped anywhere: it settles on the nearest side edge at the height it was let go.
    const bottom = clampBottom(press.bottom - offset.y, window.innerHeight, this.bubbleSize());
    const edge = snapEdge(dropped.x, window.innerWidth);
    // An open panel comes back where the bubble now is, on the side that has room.
    this.placeBubble(bottom, edge);
    this.endPress();
    // It keeps its dragged look until the new place is rendered, then glides there.
    this.afterRender(() => {
      this.cancelMotion = animateDrop(press.bubble, dropped);
      if (this.state.open()) {
        this.scrollToEnd();
        this.focusComposerOrLog();
      }
    });
  }

  /**
   * Alt + arrows move the bubble without a pointer: up and down by a step, left and right to the
   * other edge of the screen. The arrow keys alone keep their usual job.
   */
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

  /** Hides the bubble from the panel's header, the way for those who cannot drag it to the target. */
  hideBubble(): void {
    this.state.open.set(false);
    this.bubble.hide();
    // The launcher is gone: the way back that the course page offers takes the focus.
    this.bubble.requestRestoreFocus();
  }

  /** Puts the bubble at a height and an edge, remembers it and gives an open panel its side. */
  private placeBubble(bottom: number, edge: BubbleEdge): void {
    this.bubbleBottom.set(bottom);
    this.bubbleEdge.set(edge);
    saveBubbleBottom(bottom);
    saveBubbleEdge(edge);
    if (this.state.open()) this.updatePanelSide(bottom);
  }

  /** The saved height, kept on screen at the size of this window; `null` when never moved. */
  private storedBottom(): number | null {
    const stored = loadBubbleBottom();
    return stored === null
      ? null
      : clampBottom(stored, window.innerHeight, BUBBLE_SIZE * this.scale());
  }

  /**
   * A resized window changes the room around the bubble, and may come with another root font size:
   * the geometry is measured again and the open panel picks its side again. Once per frame, so
   * dragging the window edge does not recalculate styles on every event.
   */
  onResize(): void {
    if (this.resizeFrame) return;
    this.resizeFrame = requestAnimationFrame(() => {
      this.resizeFrame = 0;
      this.scale.set(rootScale());
      // A smaller window can leave the bubble below its floor: bring it back on screen.
      const bottom = this.bubbleBottom();
      if (bottom !== null) {
        this.bubbleBottom.set(clampBottom(bottom, window.innerHeight, this.bubbleSize()));
      }
      if (this.state.open()) this.updatePanelSide();
    });
  }

  /** Chooses the side of the bubble with room for the panel, from where the bubble really is. */
  private updatePanelSide(restBottom?: number): void {
    const bubble = this.query<HTMLElement>('.agent-chat-launcher');
    if (!bubble) return;
    // Right after a drop the bubble is still drawn where it was let go: its resting place is given.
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
    const container = this.query<HTMLElement>('.agent-chat');
    const floor = container
      ? parseFloat(getComputedStyle(container).getPropertyValue('--agent-chat-floor'))
      : Number.NaN;
    return Number.isFinite(floor) ? floor : BUBBLE_MARGIN;
  }

  /**
   * The pointer left the bubble. The tooltip may come back, but only after the kit's own tooltip
   * has had time to close: it hangs on for 120 ms after a mouse leave, at the launcher's place.
   */
  onBubblePointerLeave(): void {
    if (this.dragging()) return;
    clearTimeout(this.tooltipTimer);
    this.tooltipTimer = setTimeout(() => this.suppressTooltip.set(false), TOOLTIP_RELEASE_MS);
  }

  /** A fresh hover: the student really is over the bubble, so its tooltip may show. */
  onBubblePointerEnter(): void {
    if (this.dragging()) return;
    clearTimeout(this.tooltipTimer);
    this.suppressTooltip.set(false);
  }

  /** The browser took the pointer back (or it was lost): the press can never end by itself. */
  onBubblePointerCancel(): void {
    const bubble = this.press?.bubble;
    this.endPress();
    if (bubble) resetMotion(bubble);
  }

  /** Ends the press. A bubble left mid-air by a drop is handed to its own animation, not reset. */
  private endPress(): void {
    const press = this.press;
    const wasDragging = this.dragging();
    this.press = null;
    this.offset = { x: 0, y: 0 };
    this.dragging.set(false);
    this.overHideTarget.set(false);
    if (press && !wasDragging) resetMotion(press.bubble);
  }

  /** Enter sends; Shift+Enter (or an IME composition) keeps writing. */
  onComposerKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
    event.preventDefault();
    this.send();
  }

  /** Sends the draft, or retries the pending question with its key. */
  send(): void {
    const pending = this.state.begin();
    if (!pending) return;
    this.afterRender(() => this.scrollToEnd());
    this.inFlight = this.service
      .ask(this.cohortId(), pending.text, pending.key)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: turn => {
          this.state.succeed(turn);
          this.afterRender(() => this.scrollToEnd());
        },
        error: (error: unknown) => {
          const failure = agentChatFailure(error);
          this.state.fail(failure, errorDetail(error));
          if (failure === 'forbidden') this.forbidden.set(true);
          // A 409 may mean the turn was being saved: the history then brings it back.
          if (failure === 'unavailable' || errorStatus(error) === 409) this.chat.reload();
        },
      });
  }

  /** Retries the failed question; the retry button goes away, so the focus moves to the history. */
  retry(): void {
    this.send();
    this.afterRender(() => this.query<HTMLElement>('.agent-chat-log')?.focus());
  }

  /** The composer when it takes a question; the history when it is disabled (no questions left). */
  private focusComposerOrLog(): void {
    const composer = this.query<HTMLTextAreaElement>('textarea');
    if (composer && !composer.disabled) composer.focus();
    else this.query<HTMLElement>('.agent-chat-log')?.focus();
  }

  private afterRender(fn: () => void): void {
    afterNextRender(fn, { injector: this.injector });
  }

  private scrollToEnd(): void {
    const log = this.query<HTMLElement>('.agent-chat-log');
    if (log) log.scrollTop = log.scrollHeight;
  }

  private query<T extends Element>(selector: string): T | null {
    return this.host.nativeElement.querySelector<T>(selector);
  }
}
