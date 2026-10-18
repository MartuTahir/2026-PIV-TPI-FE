import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { ItemKind } from '@2026-p4-fe/ui';

import { SpriteLayer } from './item-icon-sprites';
import { hasIconVariants, variantLayers } from './item-icon-variants';

/**
 * A kit item sprite drawn with one of its colour variants (decorative, like the kit icon).
 * TODO(ui-kit#157): replace with GenericItemIcon once it takes a colour variant.
 */
@Component({
  selector: 'app-item-variant-sprite',
  standalone: true,
  template: `
    <!-- ui-review: pixel-art item sprite from the kit's ITEM_SPRITES, recoloured; not a line icon GenericIcon draws -->
    <svg
      viewBox="0 0 20 20"
      [attr.width]="size()"
      [attr.height]="size()"
      shape-rendering="crispEdges"
      aria-hidden="true"
    >
      @for (layer of layers(); track $index) {
        <path [attr.d]="layer.d" [attr.fill]="layer.fill" />
      }
    </svg>
  `,
  styleUrl: './item-variant-sprite.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ItemVariantSpriteComponent {
  readonly kind = input.required<ItemKind>();
  readonly variant = input.required<string>();
  readonly tier = input(1);
  readonly size = input(32);

  protected readonly layers = computed((): readonly SpriteLayer[] => {
    const kind = this.kind();
    return hasIconVariants(kind) ? variantLayers(kind, this.tier(), this.variant()) : [];
  });
}
