import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Centered card shell shared by the auth pages that aren't a single short form (login, reset). */
@Component({
  selector: 'app-auth-shell',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './auth-shell.html',
  styleUrl: './auth-shell.css',
})
export class AuthShell {
  readonly title = input.required<string>();
  readonly subtitle = input<string>();
  readonly maxWidth = input(448);
}
