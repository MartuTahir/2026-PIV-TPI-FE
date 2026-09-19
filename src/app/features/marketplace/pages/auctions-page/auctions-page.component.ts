import { Component, ChangeDetectionStrategy, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Auction } from '../../data-access/marketplace.models';

@Component({
  selector: 'app-auctions-page',
  standalone: true,
  imports: [CommonModule],
  template: `
    <section>
      <h2>Auctions</h2>
      @if (auctions().length === 0) {
        <p>No active auctions.</p>
      } @else {
        <ul>
          @for (auction of auctions(); track auction.id) {
            <li>{{ auction.id }}</li>
          }
        </ul>
      }
    </section>
  `,
  styles: [':host { display: block; padding: 1.5rem; }'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuctionsPageComponent {
  readonly auctions = signal<Auction[]>([]);
}
