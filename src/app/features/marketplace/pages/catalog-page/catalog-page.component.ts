import { Component, ChangeDetectionStrategy, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-catalog-page',
  standalone: true,
  imports: [CommonModule],
  template: `
    <section>
      <h2>Catalog</h2>
      @if (items().length === 0) {
        <p>No items available.</p>
      } @else {
        <ul>
          @for (item of items(); track item.id) {
            <li>{{ item.name }}</li>
          }
        </ul>
      }
    </section>
  `,
  styles: [':host { display: block; padding: 1.5rem; }'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class CatalogPageComponent {
  items = signal<any[]>([]);
}