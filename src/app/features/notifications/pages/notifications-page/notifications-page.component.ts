import { Component, ChangeDetectionStrategy, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Notification } from '../../data-access/notifications.models';

@Component({
  selector: 'app-notifications-page',
  standalone: true,
  imports: [CommonModule],
  template: `
    <section>
      <h2>Notifications</h2>
      @if (notifications().length === 0) {
        <p>No new notifications.</p>
      } @else {
        <ul>
          @for (n of notifications(); track n.id) {
            <li>{{ n.title }}</li>
          }
        </ul>
      }
    </section>
  `,
  styles: [':host { display: block; padding: 1.5rem; }'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotificationsPageComponent {
  readonly notifications = signal<Notification[]>([]);
}
