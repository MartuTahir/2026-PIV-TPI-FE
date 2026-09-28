import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { GenericSubtitle, GenericTitle } from '@2026-p4-fe/ui';

/** Centered card shell shared by the auth pages that aren't a single short form (login, reset). */
@Component({
  selector: 'app-auth-shell',
  standalone: true,
  imports: [GenericTitle, GenericSubtitle],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './auth-shell.html',
  styleUrl: './auth-shell.css',
})
export class AuthShell {
  readonly title = input.required<string>();
  readonly subtitle = input<string>();
  readonly maxWidth = input(448);
}
