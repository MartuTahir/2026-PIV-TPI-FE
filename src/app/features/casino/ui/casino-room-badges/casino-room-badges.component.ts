import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { GenericBadge } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { casinoNow } from '../../data-access/casino-clock';
import { enumKey, roomOpenStatus } from '../../data-access/casino-room-display';
import { CasinoRoom, CasinoRoomStatus } from '../../data-access/casino.models';

const STATUS_TONE: Record<CasinoRoomStatus, 'neutral' | 'success' | 'gold'> = {
  DRAFT: 'neutral',
  PUBLISHED: 'success',
  PAUSED: 'gold',
};

/**
 * The game of a room and where it stands: its status for the staff, or whether its schedule lets
 * it be played now for a student (including its opening time when closed). Each badge says it in
 * words, never by colour alone.
 */
@Component({
  selector: 'app-casino-room-badges',
  imports: [GenericBadge, TPipe],
  template: `
    <generic-badge size="sm" tone="primary">{{ 'casino.game.' + gameKey() | t }}</generic-badge>
    @if (room().status; as status) {
      <generic-badge size="sm" [tone]="statusTone()">
        {{ 'casino.status.' + key(status) | t }}
      </generic-badge>
    } @else {
      <generic-badge size="sm" [tone]="openStatus().open ? 'success' : 'neutral'">
        {{ openStatus().label }}
      </generic-badge>
    }
  `,
  styleUrl: './casino-room-badges.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CasinoRoomBadgesComponent {
  private readonly i18n = inject(I18nPort);

  readonly room = input.required<CasinoRoom>();

  protected readonly key = enumKey;
  protected readonly gameKey = computed(() => enumKey(this.room().game));
  protected readonly statusTone = computed(() => STATUS_TONE[this.room().status ?? 'DRAFT']);
  private readonly now = casinoNow();

  protected readonly openStatus = computed(() => {
    this.i18n.lang();
    return roomOpenStatus(this.room(), this.i18n, this.now());
  });
}
