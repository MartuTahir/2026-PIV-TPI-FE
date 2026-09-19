import { Component, ChangeDetectionStrategy, inject, signal, input } from '@angular/core';
import { CommonModule } from '@angular/common';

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
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RoadmapPageComponent {
  courseId = input<string>();
  roadmap = signal<any>(null);
}