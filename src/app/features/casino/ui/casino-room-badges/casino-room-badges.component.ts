import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { GenericBadge } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { enumKey } from '../../data-access/casino-room-display';
import { CasinoRoom, CasinoRoomStatus } from '../../data-access/casino.models';

const STATUS_TONE: Record<CasinoRoomStatus, 'neutral' | 'success' | 'gold'> = {
  DRAFT: 'neutral',
  PUBLISHED: 'success',
  PAUSED: 'gold',
};

/**
 * The game of a room and where it stands: its status for the staff, or whether its schedule lets
 * it be played now for a student. Each badge says it in words, never by colour alone.
 */
@Component({
  selector: 'app-casino-room-badges',
  imports: [GenericBadge, TPipe],
  template: `
    <generic-badge tone="primary">{{ 'casino.game.' + gameKey() | t }}</generic-badge>
    @if (room().status; as status) {
      <generic-badge [tone]="statusTone()">{{ 'casino.status.' + key(status) | t }}</generic-badge>
    } @else if (room().openNow !== undefined) {
      <generic-badge [tone]="room().openNow ? 'success' : 'neutral'">
        {{ (room().openNow ? 'casino.rooms.openNow' : 'casino.rooms.closedNow') | t }}
      </generic-badge>
    }
  `,
  styleUrl: './casino-room-badges.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CasinoRoomBadgesComponent {
  readonly room = input.required<CasinoRoom>();

  protected readonly key = enumKey;
  protected readonly gameKey = computed(() => enumKey(this.room().game));
  protected readonly statusTone = computed(() => STATUS_TONE[this.room().status ?? 'DRAFT']);
}
