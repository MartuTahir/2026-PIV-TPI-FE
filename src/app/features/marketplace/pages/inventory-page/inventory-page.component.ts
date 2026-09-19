import { Component, ChangeDetectionStrategy, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { InventoryItem } from '../../data-access/marketplace.models';

@Component({
  selector: 'app-inventory-page',
  standalone: true,
  imports: [CommonModule],
  template: `
    <section>
      <h2>My Inventory</h2>
      @if (inventory().length === 0) {
        <p>Inventory empty.</p>
      } @else {
        <ul>
          @for (item of inventory(); track item.id) {
            <li>{{ item.itemId }}</li>
          }
        </ul>
      }
    </section>
  `,
  styles: [':host { display: block; padding: 1.5rem; }'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InventoryPageComponent {
  readonly inventory = signal<InventoryItem[]>([]);
}
