import { Component, ChangeDetectionStrategy, inject, signal, input } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-ranking-page',
  standalone: true,
  imports: [CommonModule],
  template: `
    <section>
      <h2>Leaderboard</h2>
      @if (ranking().length === 0) {
        <p>No ranking data available.</p>
      } @else {
        <ul>
          @for (entry of ranking(); track entry.userId) {
            <li>{{ entry.userId }} - {{ entry.score }}</li>
          }
        </ul>
      }
    </section>
  `,
  styles: [':host { display: block; padding: 1.5rem; }'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RankingPageComponent {
  courseId = input<string>();
  ranking = signal<any[]>([]);
}