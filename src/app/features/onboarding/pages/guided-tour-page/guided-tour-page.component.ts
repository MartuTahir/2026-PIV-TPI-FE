import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router } from '@angular/router';

/**
 * Guided tour wrapper page for new users.
 */
@Component({
  selector: 'app-guided-tour-page',
  standalone: true,
  template: `
    <div class="tour-container">
      <h2>Welcome to the Platform!</h2>
      <p>Let's take a quick look around so you know where everything is.</p>

      <div class="tour-card">
        <h3>Dashboard</h3>
        <p>This is where you will see your upcoming assignments and grades.</p>
      </div>

      <div class="actions">
        <button (click)="finishTour()">Finish Tour</button>
      </div>
    </div>
  `,
  styles: [
    `
      .tour-container {
        max-width: 600px;
        margin: 3rem auto;
        padding: 2rem;
        text-align: center;
      }
      .tour-card {
        background: white;
        border: 1px solid #ddd;
        padding: 2rem;
        border-radius: 8px;
        margin: 2rem 0;
        box-shadow: 0 2px 4px rgba(0, 0, 0, 0.05);
      }
      button {
        padding: 0.75rem 2rem;
        background: #0056b3;
        color: white;
        border: none;
        border-radius: 4px;
        cursor: pointer;
        font-weight: bold;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GuidedTourPageComponent {
  private readonly router = inject(Router);

  finishTour(): void {
    void this.router.navigate(['/profile']);
  }
}
