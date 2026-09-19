import { Component, ChangeDetectionStrategy, signal, input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Roadmap } from '../../data-access/roadmap.models';

@Component({
  selector: 'app-roadmap-page',
  standalone: true,
  imports: [CommonModule],
  template: `
    <section>
      <h2>Course Roadmap</h2>
      @if (roadmap()) {
        <p>Roadmap loaded.</p>
      } @else {
        <p>Loading roadmap...</p>
      }
    </section>
  `,
  styles: [':host { display: block; padding: 1.5rem; }'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RoadmapPageComponent {
  readonly courseId = input<string>();
  readonly roadmap = signal<Roadmap | null>(null);
}
