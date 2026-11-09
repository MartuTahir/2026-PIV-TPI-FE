import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  model,
  output,
  viewChild,
} from '@angular/core';

import {
  GenericButton,
  GenericButtonStyle,
  GenericIcon,
  GenericIconButton,
  GenericSegmented,
  GenericSegmentedOption,
  GenericTooltip,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../i18n';
import { AssistantChatBodyComponent } from './assistant-chat-body.component';
import {
  AssistantChatMessage,
  AssistantChatNotice,
  AssistantChatTarget,
} from './assistant-chat.models';

let nextId = 0;

/**
 * Floating, non-modal chat with one or more targets (the course agent, the help bot): a round
 * launcher at the bottom right and a panel the person keeps open while reading the page. It is
 * presentational: the caller owns the conversation, the sending and the failures, and passes
 * them down.
 *
 * The selector between targets appears only when more than one is given, so a view that offers a
 * single target shows a plain chat.
 */
@Component({
  selector: 'app-assistant-chat',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(keydown.escape)': 'close()' },
  imports: [
    GenericButton,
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

  select(id: string): void {
    if (id === this.activeId()) return;
    this.activeId.set(id);
    this.afterRender(() => this.body()?.focusComposer());
  }

  toggle(event: MouseEvent): void {
    if (this.open()) {
      this.close(event);
      return;
    }
    this.open.set(true);
    this.afterRender(() => this.body()?.focusComposer());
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
