import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { GenericSwitch } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';

/**
 * Control that silences or unsilences a chat room (HU3/17 T06).
 *
 * Accessibility:
 *  - It is the kit's `GenericSwitch`, a native checkbox with `role="switch"`, so the
 *    keyboard reaches it with `Tab` and toggles it with `Space`, and the switch state
 *    is exposed to assistive technology without extra ARIA.
 *  - The state also reads as text in a polite live region ("Chat silenciado" /
 *    "Chat con avisos"), so it is announced on every change and never conveyed by the
 *    switch position or a colour alone.
 *
 * It owns no domain logic and no state: the container answers `mutedChange` and feeds the
 * result back through `muted`, which is what the switch and the announcement show. A
 * container that applies the change optimistically therefore keeps both in step even when
 * the backend later refuses it.
 */
@Component({
  selector: 'app-chat-mute-toggle',
  standalone: true,
  imports: [GenericSwitch, TPipe],
  template: `
    <div class="mute">
      <generic-switch
        [label]="'chat.mute.switchLabel' | t"
        [checked]="muted()"
        [disabled]="busy()"
        (checkedChange)="mutedChange.emit($event)"
      />
      <p class="mute-state" role="status">{{ stateKey() | t }}</p>
    </div>
  `,
  styleUrl: './chat-mute-toggle.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatMuteToggleComponent {
  /** Whether the room is silenced right now. */
  readonly muted = input.required<boolean>();
  /** True while a change is in flight: the switch cannot be toggled again. */
  readonly busy = input(false);

  /** The state the person asked for. */
  readonly mutedChange = output<boolean>();

  /** Key of the text the live region announces. */
  readonly stateKey = computed(() =>
    this.muted() ? 'chat.mute.stateMuted' : 'chat.mute.stateActive',
  );
}
