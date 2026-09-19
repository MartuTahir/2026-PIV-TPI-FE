import { Component, ChangeDetectionStrategy, inject, signal, input } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-channel-page',
  standalone: true,
  imports: [CommonModule],
  template: `
    <section>
      <h2>Channel Chat</h2>
      @if (messages().length === 0) {
        <p>No messages in this channel.</p>
      } @else {
        <ul>
          @for (m of messages(); track m.id) {
            <li>{{ m.content }}</li>
          }
        </ul>
      }
    </section>
  `,
  styles: [':host { display: block; padding: 1.5rem; }'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ChannelPageComponent {
  channelId = input<string>();
  messages = signal<any[]>([]);
}