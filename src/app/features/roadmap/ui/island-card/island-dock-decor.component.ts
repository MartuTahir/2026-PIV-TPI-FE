import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** The specks of the weather of a biome. */
const MOTES = Array.from({ length: 14 }, (_, index) => index);

/**
 * What the biome paints on the card of an island, under its text: the stone slab, the effect that
 * moves over it, the fringe on its edge, the drawings, the gold shine of a finished island, the
 * weather and the fog of a closed unit. It has no box of its own: the layers are positioned
 * against the card, which also gives them the colours of the biome.
 */
@Component({
  selector: 'app-island-dock-decor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <!-- The slab of stone: a layer of its own, so its shadow is not painted again with every move
         of the things that animate over it. -->
    <span class="island-slab" aria-hidden="true"></span>
    <!-- What the biome makes of the slab: an effect that moves over it, and a fringe on its edge. -->
    <span class="island-fx" aria-hidden="true"></span>
    <span class="island-fringe" aria-hidden="true"></span>
    <!-- Drawings of the biome over the face: cobwebs and bats in the cemetery. -->
    <span class="island-trim" aria-hidden="true"></span>
    @if (complete()) {
      <!-- A finished island: a shine runs over its gold rim from time to time. -->
      <span class="island-gold" aria-hidden="true"></span>
    }
    <!-- The weather of the biome: snow, embers, petals, stars... drifting over the stone. -->
    <span class="island-motes" aria-hidden="true" [class.falling]="falling()">
      @for (mote of motes; track mote) {
        <i [style.--i]="mote"></i>
      }
    </span>
    @if (locked()) {
      <!-- Fog veil of a unit the student cannot enter yet: a token-built layer, never plain
           opacity, so it disappears the moment the unit unlocks. -->
      <span class="island-fog" aria-hidden="true"></span>
    }
    <span class="island-flora" aria-hidden="true"></span>
  `,
  styleUrl: './island-dock-decor.component.css',
})
export class IslandDockDecorComponent {
  /** A finished island wears a gold shine. */
  readonly complete = input(false);
  /** A closed unit is under fog. */
  readonly locked = input(false);
  /** Whether the specks of the weather fall (snow, petals) or rise (embers, sparks). */
  readonly falling = input(false);
  protected readonly motes = MOTES;
}
