import { Component, ChangeDetectionStrategy, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { DashboardOverview } from '../../data-access/dashboard.models';

@Component({
  selector: 'app-dashboard-page',
  standalone: true,
  imports: [CommonModule],
  template: `
    <section>
      <h2>My Dashboard</h2>
      @if (overview()) {
        <p>Active Courses: {{ overview()?.activeCourses }}</p>
      } @else {
        <p>Loading dashboard...</p>
      }
    </section>
  `,
  styles: [':host { display: block; padding: 1.5rem; }'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashboardPageComponent {
  readonly overview = signal<DashboardOverview | null>(null);
}
