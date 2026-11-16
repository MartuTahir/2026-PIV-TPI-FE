import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { GenericButtonStyle, GenericCard, GenericDataList, GenericTitle } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { roomHighlights } from '../../data-access/casino-room-display';
import { CasinoRoom } from '../../data-access/casino.models';
import { CasinoRoomBadgesComponent } from '../casino-room-badges/casino-room-badges.component';

/** One room of the list: its name, game, standing and what it asks to play, with the way to its detail. */
@Component({
  selector: 'app-casino-room-card',
  imports: [
    CasinoRoomBadgesComponent,
    GenericButtonStyle,
    GenericCard,
    GenericDataList,
    GenericTitle,
    RouterLink,
    TPipe,
  ],
  template: `
    <generic-card [fill]="true">
      <article class="room">
        <header class="head">
          <generic-title [level]="3">{{ room().name }}</generic-title>
          <app-casino-room-badges [room]="room()" />
        </header>
        <generic-data-list [items]="facts()" dense />
        <a
          class="more"
          genericButton
          variant="secondary"
          size="sm"
          [routerLink]="link()"
          [attr.aria-label]="'casino.rooms.detailAria' | t: { name: room().name }"
        >
          {{ 'casino.rooms.detail' | t }}
        </a>
      </article>
    </generic-card>
  `,
  styleUrl: './casino-room-card.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CasinoRoomCardComponent {
  private readonly i18n = inject(I18nPort);

  readonly room = input.required<CasinoRoom>();
  /** Route of the room detail. */
  readonly link = input.required<string>();

  protected readonly facts = computed(() => {
    this.i18n.lang();
    return roomHighlights(this.room(), this.i18n);
  });
}
