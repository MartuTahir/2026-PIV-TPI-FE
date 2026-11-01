import { ChangeDetectionStrategy, Component, signal } from '@angular/core';

import { GenericButtonStyle, GenericIcon, GenericTooltip } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { PracticalEnvironmentModalComponent } from '../../../challenges/practical-challenges/ui/practical-environment-modal/practical-environment-modal.component';

/**
 * Button that opens the download of the practical environment (the IDE) of a course. It is the
 * same control in the student HUD and in the teacher header: the image is the general one of the
 * platform, so both roles see the same command. The caller decides whether the course offers it
 * (a course with a Git organization), never this component.
 *
 * The dialog is mounted only while it is open, so the environment is read on demand.
 */
@Component({
  selector: 'app-practical-environment-button',
  imports: [
    GenericButtonStyle,
    GenericIcon,
    GenericTooltip,
    PracticalEnvironmentModalComponent,
    TPipe,
  ],
  template: `
    <generic-tooltip [text]="'practicalEnvironment.tooltip' | t">
      <button
        genericButton
        variant="secondary"
        size="sm"
        type="button"
        class="environment-link"
        (click)="environmentOpen.set(true)"
      >
        <generic-icon name="terminal" [size]="16" />
        {{ 'practicalEnvironment.open' | t }}
      </button>
    </generic-tooltip>

    @if (environmentOpen()) {
      <app-practical-environment-modal [(open)]="environmentOpen" />
    }
  `,
  styles: `
    :host {
      display: inline-flex;
    }

    /*
     * A tool, not inventory: the page background (darker than the HUD surface) keeps this button
     * apart from "Mochila" and "Mis insignias" without inventing a color.
     */
    .environment-link {
      justify-content: center;
      white-space: nowrap;
      background: var(--tpi-bg);
      border-color: var(--tpi-border);
      color: var(--tpi-text);
    }

    .environment-link:hover {
      background: color-mix(in srgb, var(--tpi-text) 8%, var(--tpi-bg));
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PracticalEnvironmentButtonComponent {
  /** The download of the IDE is open. */
  protected readonly environmentOpen = signal(false);
}
