import { Component, ChangeDetectionStrategy, signal, input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ChatMessage } from '../../data-access/chat.models';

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
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChannelPageComponent {
  readonly channelId = input<string>();
  readonly messages = signal<ChatMessage[]>([]);
}
