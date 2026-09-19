import { Component, ChangeDetectionStrategy, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-channel-list-page',
  standalone: true,
  imports: [CommonModule],
  template: `
    <section>
      <h2>Channels</h2>
      @if (channels().length === 0) {
        <p>No channels found.</p>
      } @else {
        <ul>
          @for (c of channels(); track c.id) {
            <li>{{ c.name }}</li>
          }
        </ul>
      }
    </section>
  `,
  styles: [':host { display: block; padding: 1.5rem; }'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ChannelListPageComponent {
  channels = signal<any[]>([]);
}