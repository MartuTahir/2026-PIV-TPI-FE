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
  GenericCheckbox,
  GenericEmptyState,
  GenericIcon,
  GenericIconButton,
  GenericTextarea,
  GenericTooltip,
} from '@2026-p4-fe/ui';

import { valueOr } from '../../../../core/http/safe-resource';
import { httpStatusOf } from '../../../../core/models/problem-details.model';
import { errorCode, errorDetail, errorStatus } from '../../../../core/http/user-error-message';
import { RegionalFormatService } from '../../../../core/format';
import { TPipe } from '../../../../core/i18n';
import { stripInlineCitations } from '../../../../shared/agent/agent.models';
import { AgentSourcesComponent } from '../../../../shared/ui/agent-sources/agent-sources.component';
import {
  AGENT_CHAT_MAX_LENGTH,
  AGENT_CHAT_MAX_SOURCES,
  AgentChatMessage,
} from '../../data-access/agent-chat.models';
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
  loadBubbleBottom,
  loadBubbleEdge,
  panelSide as choosePanelSide,
  rootScale,
  saveBubbleBottom,
  saveBubbleEdge,
} from './agent-chat-bubble';
import { BubbleDragController } from './agent-chat-bubble-drag';
import {
  groupSourcesByUnit,
  loadUnselectedSources,
  saveUnselectedSources,
} from './agent-chat-sources';
import { messageInstant } from './agent-chat-time';
import { AgentChatBubbleService } from './agent-chat-bubble.service';
import { AgentChatState, agentChatFailure } from './course-agent-chat.state';

let nextId = 0;

/** How far one Alt + Up / Down key press moves the bubble, in px at the default font size. */
const KEYBOARD_STEP = 48;
/** How long a question waits for the sources: past it, it asks with all the material and says so. */
export const SOURCES_WAIT_MS = 8000;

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
    GenericCheckbox,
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
  private readonly regional = inject(RegionalFormatService);

  readonly maxLength = AGENT_CHAT_MAX_LENGTH;
  readonly maxSources = AGENT_CHAT_MAX_SOURCES;
  /** Sizes of the bubble and its hide target: the stylesheet takes them from here, so they agree. */
  private readonly scale = signal(rootScale());
  protected readonly bubbleSize = computed(() => BUBBLE_SIZE * this.scale());
  protected readonly targetSize = computed(() => HIDE_TARGET_SIZE * this.scale());
  protected readonly targetOffset = computed(() => HIDE_TARGET_OFFSET * this.scale());
  readonly panelId = `agent-chat-panel-${++nextId}`;
  readonly titleId = `${this.panelId}-title`;
  readonly sourcesId = `${this.panelId}-sources`;

  readonly state = new AgentChatState();
  // error-toast-exempt: the widget just does not show when its chat cannot be read.
  readonly chat = this.service.chat(() => this.cohortId());
  // error-toast-exempt: without its sources the chat answers with all the material, as before.
  readonly sourcesRef = this.service.sources(() => this.cohortId());
  /** The list of sources to tick, folded under its button so the history keeps the room. */
  readonly sourcesOpen = signal(false);
  /** The remembered choice of this course was already read: a reload keeps the one in memory. */
  private sourcesSeeded = false;
  /** The choice stored for this course, read once: the list and its failure both ask for it. */
  private storedChoice: readonly string[] | undefined;
  readonly sourceGroups = computed(() => groupSourcesByUnit(this.state.sources()));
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
  /** The pointer gesture on the bubble: drag, drop on an edge, hide target, tooltip and click guard. */
  readonly drag = new BubbleDragController({
    scale: (): number => this.scale(),
    bubbleSize: (): number => this.bubbleSize(),
    afterRender: (fn: () => void): void => this.afterRender(fn),
    drop: (bottom: number, edge: BubbleEdge): void => this.placeBubble(bottom, edge),
    dropped: (): void => {
      if (!this.state.open()) return;
      this.scrollToEnd();
      this.focusComposerOrLog();
    },
    closePanel: (): void => this.state.open.set(false),
    hide: (): void => this.bubble.hide(),
  });
  private resizeFrame = 0;
  /** The focus requests at construction: older ones were made before this widget existed. */
  private seenLauncherFocus = this.bubble.launcherFocus();

  /** The course has an agent this student can use, whether or not they hid its bubble. */
  private readonly available = computed(
    // `value()` throws while the history failed (a 403 or a 5xx): read it without throwing.
    () => !this.forbidden() && valueOr(this.chat, undefined)?.available === true,
  );
  readonly visible = computed(() => this.available() && !this.bubble.hidden());
  readonly creditsLink = computed(() => ['/courses', this.cohortId(), 'my-ai-credits']);

  constructor() {
    this.destroyRef.onDestroy(() => {
      cancelAnimationFrame(this.resizeFrame);
      this.drag.destroy();
      this.bubble.available.set(false);
    });
    effect(() => this.bubble.available.set(this.available()));
    // The student brought the bubble back by keyboard: the focus goes to it, not to <body>.
    effect(() => {
      const requests = this.bubble.launcherFocus();
      if (requests === this.seenLauncherFocus) return;
      this.seenLauncherFocus = requests;
      untracked(() =>
        this.afterRender(() => this.query<HTMLElement>('.agent-chat-launcher')?.focus()),
      );
    });
    effect(() => {
      this.cohortId();
      untracked(() => {
        this.inFlight?.unsubscribe();
        this.state.reset();
        // The next list of this course reads its remembered choice again: reset emptied it.
        this.sourcesSeeded = false;
        this.storedChoice = undefined;
        this.forbidden.set(false);
        this.sourcesOpen.set(false);
      });
    });
    effect(() => {
      const chat = valueOr(this.chat, undefined);
      if (chat) untracked(() => this.state.load(chat));
    });
    effect(() => {
      // `value()` throws while the resource is in error (e.g. 404 before the backend ships it).
      const sources = valueOr(this.sourcesRef, undefined);
      if (!sources) return;
      untracked(() => {
        const cohortId = this.cohortId();
        this.state.loadSources(
          // A body without `items` is no list at all, not a reason to break the effect.
          sources.items ?? [],
          this.sourcesSeeded ? undefined : this.storedUnselected(),
        );
        this.sourcesSeeded = true;
        // The pruned choice goes back, so a source that is gone does not stay stored.
        saveUnselectedSources(cohortId, this.state.unselected());
      });
    });
    effect(() => {
      const ref = this.sourcesRef;
      const status = ref.status();
      const failed = status === 'error' && this.sourcesFailed(ref.error());
      const loading = status === 'loading' && !ref.hasValue();
      untracked(() =>
        this.state.sourcesStatus.set(failed ? 'unavailable' : loading ? 'loading' : 'ready'),
      );
    });
    // A list that never comes must not hold the chat back for good.
    effect(onCleanup => {
      if (this.state.sourcesStatus() !== 'loading') return;
      const timer = setTimeout(() => this.state.sourcesStatus.set('unavailable'), SOURCES_WAIT_MS);
      onCleanup(() => clearTimeout(timer));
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

  /**
   * The hour of a message as the rest of the platform writes it: the zone (SYS-02) and the time
   * format (SYS-03) the admin set, not the browser's. Empty when the date cannot be read.
   */
  protected clock(createdAt: string): string {
    const instant = messageInstant(createdAt);
    return instant ? this.regional.time(instant) : '';
  }

  toggle(event?: MouseEvent): void {
    if (this.drag.consumeClick(event)) return;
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

  /** The scale is measured again at every press, as the font size may have changed since. */
  onBubblePointerDown(event: PointerEvent): void {
    this.scale.set(rootScale());
    this.drag.pointerDown(event);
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
   * Whether a failed list must be told. A 404 means the endpoint is not there yet: all the material
   * is the expected case. A 409 means the agent does not answer in the course: the chat tells that
   * itself, so "it answers from all the material" would be wrong. A 401/403 has its own handling,
   * unless the student had unticked sources: asking with all of them without a word would skip it.
   */
  private sourcesFailed(error: unknown): boolean {
    const status = httpStatusOf(error);
    if (status === 404 || status === 409) return false;
    if (errorCode(error) === 'LLM_AGENT_CHAT_UNAVAILABLE') return false;
    if (status === 401 || status === 403) {
      return this.storedUnselected().length > 0;
    }
    return true;
  }

  /** The sources the student had unticked in this course, read from storage once per course. */
  private storedUnselected(): readonly string[] {
    this.storedChoice ??= loadUnselectedSources(this.cohortId());
    return this.storedChoice;
  }

  /** Ticks or unticks a source, and remembers it for this course. */
  setSource(id: string, selected: boolean): void {
    this.state.setSource(id, selected);
    saveUnselectedSources(this.cohortId(), this.state.unselected());
  }

  /** Ticks every source, or none. */
  setAllSources(selected: boolean): void {
    this.state.setAllSources(selected);
    saveUnselectedSources(this.cohortId(), this.state.unselected());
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
      .ask(this.cohortId(), pending.text, pending.key, pending.documentIds)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: turn => {
          this.state.succeed(turn);
          this.afterRender(() => {
            this.scrollToEnd();
            this.returnFocusToComposer();
          });
        },
        error: (error: unknown) => {
          const failure = agentChatFailure(error);
          this.state.fail(failure, errorDetail(error));
          if (failure === 'forbidden') this.forbidden.set(true);
          // A chosen source is no longer available: the list comes again, open to pick another.
          if (failure === 'noSources') {
            this.sourcesRef.reload();
            this.sourcesOpen.set(true);
          }
          this.afterRender(() => this.returnFocusToComposer());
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

  /**
   * The composer is disabled while a question is on its way, and that drops its focus on <body>.
   * Once it is enabled again the student can keep writing, unless they moved on to something else.
   */
  private returnFocusToComposer(retries = 1): void {
    const active = this.host.nativeElement.ownerDocument.activeElement;
    if (!this.state.open() || (active && active !== active.ownerDocument.body)) return;
    const composer = this.query<HTMLTextAreaElement>('textarea');
    if (composer && !composer.disabled) composer.focus();
    // The kit may enable the field one render after this component: look once more.
    else if (composer && !this.state.outOfQuestions() && retries > 0) {
      this.afterRender(() => this.returnFocusToComposer(retries - 1));
    }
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
