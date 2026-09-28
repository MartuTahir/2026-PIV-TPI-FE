import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { GenericToast } from '@2026-p4-fe/ui';

/**
 * Root application component.
 */
@Component({
  selector: 'app-root',
  imports: [RouterOutlet, GenericToast],
  template: `
    <router-outlet />
    <generic-toast />
  `,
  styles: [
    `
      :host {
        display: block;
        min-height: 100vh;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppComponent {}
