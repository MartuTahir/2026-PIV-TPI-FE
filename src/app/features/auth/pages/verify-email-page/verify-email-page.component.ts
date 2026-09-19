import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';

/**
 * Page shown after a successful registration to inform the user to verify their email.
 */
@Component({
  selector: 'app-verify-email-page',
  standalone: true,
  imports: [RouterLink],
  template: `
    <div class="verify-container">
      <h2>Check your email</h2>
      <p>We've sent a verification link to your institutional email address.</p>
      <p>Please click the link to activate your account.</p>
      <a routerLink="/login">Return to Login</a>
    </div>
  `,
  styles: [
    `
      .verify-container {
        max-width: 500px;
        margin: 4rem auto;
        text-align: center;
        padding: 2rem;
        border: 1px solid #ddd;
        border-radius: 8px;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VerifyEmailPageComponent {}
