import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { GenericIcon } from '@2026-p4-fe/ui';

import { CourseBackpack } from '../../data-access/inventory.models';

/**
 * Course backpack illustration. Uses `backpack.imageUrl` when a definitive asset
 * exists; otherwise draws a pixel-art placeholder whose colors come from the
 * UI Kit accent tokens, with the course emblem (library icon or short text)
 * on the front pocket.
 */
@Component({
  selector: 'app-inventory-backpack',
  imports: [GenericIcon],
  templateUrl: './inventory-backpack.component.html',
  styleUrl: './inventory-backpack.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InventoryBackpackComponent {
  readonly backpack = input.required<CourseBackpack>();
  readonly label = input('Mochila del curso');
}
