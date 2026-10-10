import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

import { GenericButton } from '@2026-p4-fe/ui';

import { GoogleButtonText, GoogleIdentityService } from './google-identity.service';

/**
 * Sign-in with Google, wearing the app's own button. Google only issues its ID token
 * through its own button (an iframe that cannot be styled), so that button is drawn
 * invisible on top of ours: the person sees and tabs to the themed button, and the click
 * lands on Google's. Until Google is ready (or when it cannot be reached or no client id is
 * configured) our button is the only one, and pressing it only reports that Google is not
 * available. It never calls the backend.
 */
@Component({
  selector: 'app-google-button',
  standalone: true,
  imports: [GenericButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="wrap" [class.block]="block()">
      <!-- Once Google's button covers it this one is only paint: out of the tab order and the a11y tree.
           The tab stop is Google's iframe, so the focus ring is drawn on this one (see .wrap:focus-within). -->
      <div class="face" [attr.inert]="ready() ? '' : null">
        <generic-button
          type="button"
          variant="primary"
          [block]="block()"
          [disabled]="busy()"
          (click)="unavailable.emit()"
        >
          {{ label() }}
        </generic-button>
      </div>
      <div #host class="host" [class.ready]="ready()" [class.busy]="busy()"></div>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .wrap {
      position: relative;
      width: fit-content;
      max-width: 100%;
      margin-left: auto;
    }

    /* A flex box has no line box, so the button is not padded by the font's descender. */
    .face {
      display: flex;
    }

    .wrap.block .face > generic-button {
      flex: 1 1 auto;
    }

    .wrap.block {
      width: auto;
      max-width: 400px;
      margin-inline: auto;
    }

    .host {
      position: absolute;
      inset: 0;
      display: flex;
      overflow: hidden;
      opacity: 0;
      pointer-events: none;
    }

    /* Google's iframe is invisible and draws no ring: show it on the button underneath. */
    .wrap:focus-within .face {
      border-radius: var(--tpi-radius-md, 8px);
      outline: 2px solid var(--tpi-primary, currentColor);
      outline-offset: 2px;
    }

    .host.ready:not(.busy) {
      pointer-events: auto;
    }
  `,
})
export class GoogleButtonComponent {
  private readonly google = inject(GoogleIdentityService);
  private readonly host = viewChild.required<ElementRef<HTMLElement>>('host');

  /** What the stand-in button says, and what the screen reader announces. */
  readonly label = input.required<string>();
  /** What Google writes on its own button. */
  readonly gisText = input<GoogleButtonText>('continue_with');
  readonly busy = input(false);
  /** Full-width button (login form) instead of one that is as wide as its label. */
  readonly block = input(true);

  /** The ID token Google returned. */
  readonly credential = output<string>();
  /** The stand-in button was pressed: Google is not available. */
  readonly unavailable = output<void>();

  protected readonly ready = signal(false);

  constructor() {
    afterNextRender(() => {
      if (!this.google.configured) return;
      this.google
        .render(this.host().nativeElement, this.gisText(), value => this.credential.emit(value))
        .then(() => this.ready.set(true))
        .catch(() => this.ready.set(false));
    });
  }
}
