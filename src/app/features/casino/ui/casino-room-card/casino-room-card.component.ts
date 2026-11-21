import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericButton,
  GenericButtonStyle,
  GenericCard,
  GenericIcon,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { casinoNow } from '../../data-access/casino-clock';
import {
  formatClockTime,
  isRoomOpenNow,
  roomHighlights,
} from '../../data-access/casino-room-display';
import { CasinoRoom } from '../../data-access/casino.models';
import { CasinoRoomBadgesComponent } from '../casino-room-badges/casino-room-badges.component';
import { CasinoGameArtComponent } from './casino-game-art.component';

/**
 * Visual game card for one room in the list: game illustration, prominent room name, status badge,
 * two key facts (entry and bet/match), and actions tailored to the role (student: Play + Rules,
 * with Play disabled and showing the opening time when closed; staff: View details + Edit).
 */
@Component({
  selector: 'app-casino-room-card',
  imports: [
    CasinoGameArtComponent,
    CasinoRoomBadgesComponent,
    GenericButton,
    GenericButtonStyle,
    GenericCard,
    GenericIcon,
    GenericTitle,
    RouterLink,
    TPipe,
  ],
  template: `
    <generic-card [fill]="true">
      <article class="room">
        <header class="head">
          <app-casino-game-art [game]="room().game" />
          <div class="identity">
            <generic-title [level]="3" class="room-name">{{ room().name }}</generic-title>
            <app-casino-room-badges [room]="room()" />
          </div>
        </header>

        <dl class="facts">
          @for (fact of facts(); track fact.label) {
            <div class="fact">
              <dt>{{ fact.label }}</dt>
              <dd class="tpi-num">{{ fact.value }}</dd>
            </div>
          }
        </dl>

        <footer class="actions">
          @if (staff()) {
            <a
              genericButton
              variant="secondary"
              size="sm"
              [routerLink]="link()"
              [attr.aria-label]="'casino.rooms.detailAria' | t: { name: room().name }"
            >
              {{ 'casino.rooms.detail' | t }}
            </a>
            @if (editLink(); as editUrl) {
              <a
                genericButton
                variant="ghost"
                size="sm"
                [routerLink]="editUrl"
                [attr.aria-label]="'casino.rooms.editAria' | t: { name: room().name }"
              >
                <generic-icon name="edit" [size]="16" />
                {{ 'casino.actions.edit' | t }}
              </a>
            }
          } @else {
            @if (canPlay() && playLink(); as playUrl) {
              <a
                genericButton
                variant="primary"
                size="sm"
                [routerLink]="playUrl"
                [attr.aria-label]="'casino.rooms.playAria' | t: { name: room().name }"
              >
                <generic-icon name="play" [size]="16" />
                {{ 'casino.play.actions.play' | t }}
              </a>
            } @else {
              <generic-button variant="primary" size="sm" [disabled]="true">
                <generic-icon name="clock" [size]="16" />
                {{ closedActionLabel() }}
              </generic-button>
            }
            <a
              genericButton
              variant="secondary"
              size="sm"
              [routerLink]="link()"
              [attr.aria-label]="'casino.rooms.rulesAria' | t: { name: room().name }"
            >
              {{ 'casino.rooms.rules' | t }}
            </a>
          }
        </footer>
      </article>
    </generic-card>
  `,
  styleUrl: './casino-room-card.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CasinoRoomCardComponent {
  private readonly i18n = inject(I18nPort);

  readonly room = input.required<CasinoRoom>();
  /** Route of the room detail ("Reglas" for students, "Ver detalle" for staff). */
  readonly link = input.required<string>();
  /** Route of the student play screen (`:courseId/rooms/:roomId/play`). */
  readonly playLink = input<string | null>(null);
  /** Optional route of the staff room editor (`:courseId/rooms/:roomId/edit`). */
  readonly editLink = input<string | null>(null);
  /** Whether the viewer manages rooms (staff keeps its status badge and management actions). */
  readonly staff = input(false);

  protected readonly facts = computed(() => {
    this.i18n.lang();
    return roomHighlights(this.room(), this.i18n);
  });

  private readonly now = casinoNow();

  protected readonly canPlay = computed(() => isRoomOpenNow(this.room(), this.now()));

  protected readonly closedActionLabel = computed(() => {
    this.i18n.lang();
    const time = formatClockTime(this.room().opensAt);
    return time
      ? this.i18n.t('casino.rooms.opensAt', { time })
      : this.i18n.t('casino.rooms.closedNow');
  });
}
