import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { GenericButton, GenericCard, GenericDataList, GenericTitle } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { roomHighlights } from '../../data-access/casino-room-display';
import { CasinoRoom } from '../../data-access/casino.models';
import { CasinoRoomBadgesComponent } from '../casino-room-badges/casino-room-badges.component';

/**
 * What the students will see of a room being edited: the same card the list of rooms draws, with
 * its link disabled, and under it the numbers read in plain words. Presentational.
 */
@Component({
  selector: 'app-casino-room-preview',
  imports: [
    CasinoRoomBadgesComponent,
    GenericButton,
    GenericCard,
    GenericDataList,
    GenericTitle,
    TPipe,
  ],
  template: `
    <aside class="room-preview" aria-labelledby="casino-room-preview-title">
      <header class="preview-heading">
        <h2 id="casino-room-preview-title">{{ 'casino.form.preview.title' | t }}</h2>
        <p class="sub">{{ 'casino.form.preview.sub' | t }}</p>
      </header>
      <div class="preview-content">
        <generic-card [fill]="true">
          <article class="room">
            <header class="head">
              <generic-title [level]="3">
                @if (name(); as text) {
                  {{ text }}
                } @else {
                  <span class="name-pending">{{ 'casino.form.preview.unnamed' | t }}</span>
                }
              </generic-title>
              <app-casino-room-badges [room]="room()" />
            </header>
            <generic-data-list [items]="facts()" dense />
            <generic-button class="more" variant="secondary" size="sm" [disabled]="true">
              {{ 'casino.rooms.detail' | t }}
            </generic-button>
          </article>
        </generic-card>
        @if (reading().length) {
          <p class="reading" aria-live="polite">
            @for (line of reading(); track $index) {
              <span [class.muted]="$index > 0">{{ line }}</span>
            }
          </p>
        }
        <p class="foot">
          {{ (editing() ? 'casino.form.preview.edit' : 'casino.form.preview.draft') | t }}
        </p>
      </div>
    </aside>
  `,
  styleUrl: './casino-room-preview.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CasinoRoomPreviewComponent {
  private readonly i18n = inject(I18nPort);

  /** The room as the form has it now. */
  readonly room = input.required<CasinoRoom>();
  /** The numbers in plain words: a main line and, after it, smaller ones. */
  readonly reading = input<readonly string[]>([]);
  readonly editing = input(false);

  protected readonly name = computed(() => this.room().name.trim());
  protected readonly facts = computed(() => {
    this.i18n.lang();
    return roomHighlights(this.room(), this.i18n);
  });
}
