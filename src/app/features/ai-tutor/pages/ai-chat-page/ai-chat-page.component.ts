import { Component, ChangeDetectionStrategy, inject, signal, input } from '@angular/core';
import { CommonModule } from '@angular/common';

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
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AiChatPageComponent {
  challengeId = input<string>();
  messages = signal<any[]>([]);
}