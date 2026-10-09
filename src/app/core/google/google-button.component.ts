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
 * Google's own button, drawn once its script is ready. Until then (or when
 * Google cannot be reached or no client id is configured) a plain button with
 * the same label stands in, and pressing it only reports that Google is not
 * available. It never calls the backend.
 */
@Component({
  selector: 'app-google-button',
  standalone: true,
  imports: [GenericButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div #host class="host" [class.ready]="ready()"></div>
    @if (!ready()) {
      <generic-button
        type="button"
        variant="secondary"
        [block]="true"
        [disabled]="busy()"
        (click)="unavailable.emit()"
      >
        {{ label() }}
      </generic-button>
    }
  `,
  styles: `
    :host {
      display: block;
    }

    .host {
      display: none;
      justify-content: center;
      min-height: 2.75rem;
    }

    .host.ready {
      display: flex;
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
