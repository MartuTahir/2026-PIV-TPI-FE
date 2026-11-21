import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCard,
  GenericDropdown,
  GenericIcon,
  GenericMenuItem,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { casinoNow } from '../../data-access/casino-clock';
import {
  formatClockTime,
  isRoomOpenNow,
  roomHighlights,
} from '../../data-access/casino-room-display';
import {
  RoomBankState,
  RoomCommand,
  roomDangerCommand,
  roomLiveText,
  roomMainCommand,
  roomScheduleText,
} from '../../data-access/casino-room-list';
import { CasinoRoom } from '../../data-access/casino.models';
import { CasinoRoomBadgesComponent } from '../casino-room-badges/casino-room-badges.component';
import { CasinoGameArtComponent } from './casino-game-art.component';

/** Tone of the bank badge: a published room that runs short is the urgent one. */
const BANK_BADGE_TONE: Readonly<Record<RoomBankState, 'gold' | 'danger'>> = {
  missing: 'gold',
  over: 'gold',
  short: 'danger',
};

/**
 * Visual game card for one room in the list: game illustration, prominent room name, status badge
 * and two key facts (entry and bet/match).
 *
 * A student gets Play + Rules, with Play disabled and showing the opening time when closed.
 *
 * The staff gets the behaviour of the chest card: the whole card opens the detail (stretched link
 * on the name), the ⋮ menu holds "Ver detalle", "Editar" and, in red, "Pausar" or "Eliminar", and
 * only "Publicar" / "Volver a publicar" stays in view. It also reads the schedule, who is playing
 * now and what the bank means for the room; a paused room is greyed out.
 */
@Component({
  selector: 'app-casino-room-card',
  imports: [
    CasinoGameArtComponent,
    CasinoRoomBadgesComponent,
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCard,
    GenericDropdown,
    GenericIcon,
    GenericTitle,
    RouterLink,
    TPipe,
  ],
  host: { '[class.is-link]': 'staff()' },
  template: `
    <generic-card [fill]="true" [attr.data-status]="room().status" [topAccent]="accent()">
      <article class="room">
        <header class="head">
          <app-casino-game-art [game]="room().game" />
          <div class="identity">
            @if (staff()) {
              <!-- Stretched link: the whole card opens the detail; the menu and the button stay above it. -->
              <a class="room-link" [routerLink]="link()">
                <!-- ui-review: a long name is clamped to two lines; the hover shows it whole and the heading keeps it for screen readers -->
                <h3 class="room-title" [attr.title]="room().name">{{ room().name }}</h3>
              </a>
            } @else {
              <generic-title [level]="3" class="room-name">{{ room().name }}</generic-title>
            }
            <div class="badges">
              <app-casino-room-badges [room]="room()" />
              @if (bankBadge(); as badge) {
                <generic-badge size="sm" [tone]="badge.tone">{{ badge.text }}</generic-badge>
              }
            </div>
          </div>
          @if (staff()) {
            <div class="card-menu">
              <generic-dropdown
                iconOnly
                align="right"
                [disabled]="busy()"
                [label]="'casino.rooms.moreActions' | t: { name: room().name }"
                [items]="menuItems()"
                (itemSelect)="pick($event)"
              />
            </div>
          }
        </header>

        <dl class="facts">
          @for (fact of facts(); track fact.label) {
            <div class="fact">
              <dt>{{ fact.label }}</dt>
              <dd class="tpi-num">{{ fact.value }}</dd>
            </div>
          }
        </dl>

        @if (staff()) {
          <div class="meta">
            <p class="meta-line">
              <generic-icon name="clock" [size]="13" />
              <span>{{ scheduleText() }}</span>
            </p>
            @if (liveText(); as live) {
              <p class="meta-line" [class.is-live]="(room().playersNow ?? 0) > 0">
                <span class="live-dot" aria-hidden="true"></span>
                <span>{{ live }}</span>
              </p>
            }
          </div>

          @if (mainCommand(); as command) {
            <footer class="actions staff-actions">
              <generic-button
                size="sm"
                variant="primary"
                [disabled]="busy()"
                [ariaLabel]="mainCommandAria()"
                (click)="request(command)"
              >
                {{ mainCommandText() }}
              </generic-button>
            </footer>
          }
        } @else {
          <footer class="actions">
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
          </footer>
        }
      </article>
    </generic-card>
  `,
  styleUrl: './casino-room-card.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CasinoRoomCardComponent {
  private readonly i18n = inject(I18nPort);

  readonly room = input.required<CasinoRoom>();
  /** Route of the room detail ("Reglas" for students; the whole card for staff). */
  readonly link = input.required<string>();
  /** Route of the student play screen (`:courseId/rooms/:roomId/play`). */
  readonly playLink = input<string | null>(null);
  /** Whether the viewer manages rooms (staff keeps its status badge and management actions). */
  readonly staff = input(false);
  /** Staff only: what the bank means for the room, as a badge and the colour on top. */
  readonly bankState = input<RoomBankState | null>(null);
  /** Staff only: a change is running somewhere in the list, so the commands wait for it. */
  readonly busy = input(false);

  /** Staff: "Ver detalle" of the menu. */
  readonly viewDetail = output<CasinoRoom>();
  /** Staff: "Editar" of the menu. */
  readonly edit = output<CasinoRoom>();
  /** Staff: publish, pause or delete, still to be confirmed by the page. */
  readonly commandRequest = output<{ readonly room: CasinoRoom; readonly command: RoomCommand }>();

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

  protected readonly scheduleText = computed(() => {
    this.i18n.lang();
    return roomScheduleText(this.room(), this.i18n);
  });

  protected readonly liveText = computed(() => {
    this.i18n.lang();
    return roomLiveText(this.room(), this.i18n);
  });

  protected readonly bankBadge = computed(() => {
    this.i18n.lang();
    const state = this.staff() ? this.bankState() : null;
    if (!state) return null;
    return { tone: BANK_BADGE_TONE[state], text: this.i18n.t(`casino.rooms.bankBadge.${state}`) };
  });

  /**
   * Strip of colour on top: green once published, amber for a room the bank keeps from publishing.
   * Decorative: the status and bank badges say the same in words.
   */
  protected readonly accent = computed((): 'success' | 'gold' | null => {
    if (!this.staff()) return null;
    if (this.room().status === 'PUBLISHED') return 'success';
    const state = this.bankState();
    return state === 'over' || state === 'missing' ? 'gold' : null;
  });

  protected readonly mainCommand = computed(() => roomMainCommand(this.room().status));

  protected readonly mainCommandText = computed(() => {
    this.i18n.lang();
    return this.i18n.t(
      this.room().status === 'PAUSED' ? 'casino.rooms.republish' : 'casino.actions.publish',
    );
  });

  protected readonly mainCommandAria = computed(() => {
    this.i18n.lang();
    return this.i18n.t('casino.rooms.actionAria', {
      action: this.mainCommandText(),
      name: this.room().name,
    });
  });

  /** The links and the destructive command; the menu puts the red one apart. */
  readonly menuItems = computed((): GenericMenuItem[] => {
    this.i18n.lang();
    const danger = roomDangerCommand(this.room().status);
    return [
      { id: 'viewDetail', label: this.i18n.t('casino.rooms.detail') },
      { id: 'edit', label: this.i18n.t('casino.actions.edit') },
      { id: danger, label: this.i18n.t(`casino.actions.${danger}`), danger: true },
    ];
  });

  pick(item: GenericMenuItem): void {
    const room = this.room();
    if (item.id === 'viewDetail') this.viewDetail.emit(room);
    else if (item.id === 'edit') this.edit.emit(room);
    else this.request(item.id as RoomCommand);
  }

  protected request(command: RoomCommand): void {
    if (this.busy()) return;
    this.commandRequest.emit({ room: this.room(), command });
  }
}
