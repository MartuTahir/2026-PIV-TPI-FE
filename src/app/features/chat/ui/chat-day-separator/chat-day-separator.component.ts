import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * Names the day of the messages below it. It stays at the top of the feed while its day is on
 * screen, so whoever scrolls always sees which day they are reading, and the next day pushes it out.
 */
@Component({
  selector: 'app-chat-day-separator',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p class="chat-day">{{ label() }}</p>
  `,
  styleUrl: './chat-day-separator.component.css',
})
export class ChatDaySeparatorComponent {
  readonly label = input.required<string>();
}
