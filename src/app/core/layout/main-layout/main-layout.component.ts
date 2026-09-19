import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { NavbarComponent } from '../navbar/navbar.component';

/**
 * Layout shell for every authenticated route: renders the navbar once and
 * the active feature underneath it via `router-outlet`.
 */
@Component({
  selector: 'app-main-layout',
  standalone: true,
  imports: [RouterOutlet, NavbarComponent],
  template: `
    <app-navbar />
    <main class="main-layout-content">
      <router-outlet />
    </main>
  `,
  styles: [
    `
      :host {
        display: block;
        min-height: 100vh;
        max-width: 100vw;
        overflow-x: hidden;
      }

      .main-layout-content {
        display: block;
        background-color: var(--tpi-bg, #fafafa);
        max-width: 100vw;
        overflow-x: hidden;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MainLayoutComponent {}
