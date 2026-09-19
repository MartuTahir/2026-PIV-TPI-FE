import { Component, ChangeDetectionStrategy, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-bank-page',
  standalone: true,
  imports: [CommonModule],
  template: `
    <section>
      <h2>My Bank</h2>
      @if (balance()) {
        <p>Coins: {{ balance()?.coins }}</p>
      } @else {
        <p>Loading balance...</p>
      }
    </section>
  `,
  styles: [':host { display: block; padding: 1.5rem; }'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class BankPageComponent {
  balance = signal<any>(null);
}