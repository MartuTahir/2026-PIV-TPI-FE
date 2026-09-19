import { Component, ChangeDetectionStrategy, signal, input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ChatMessage } from '../../data-access/ai-tutor.models';

@Component({
  selector: 'app-ai-chat-page',
  standalone: true,
  imports: [CommonModule],
  template: `
    <section>
      <h2>AI Tutor Chat</h2>
      @if (messages().length === 0) {
        <p>No messages yet.</p>
      } @else {
        <ul>
          @for (msg of messages(); track msg.id) {
            <li>{{ msg.role }}: {{ msg.content }}</li>
          }
        </ul>
      }
    </section>
  `,
  styles: [':host { display: block; padding: 1.5rem; }'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AiChatPageComponent {
  readonly challengeId = input<string>();
  readonly messages = signal<ChatMessage[]>([]);
}
