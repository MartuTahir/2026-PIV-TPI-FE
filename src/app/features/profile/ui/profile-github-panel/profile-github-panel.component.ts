import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { GenericButton, GenericCallout, GenericCard } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';

/**
 * GitHub link of the profile: shows the linked account and lets the user link one or
 * unlink it, with an inline confirmation (no password asked, §9.3).
 */
@Component({
  selector: 'app-profile-github-panel',
  standalone: true,
  imports: [GenericButton, GenericCallout, GenericCard, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <generic-card>
      <section class="panel" aria-labelledby="profile-github-title">
        <h2 id="profile-github-title">{{ 'profile.github.title' | t }}</h2>
        <p class="lead">{{ 'profile.github.lead' | t }}</p>

        <div class="row">
          <p class="who">
            @if (username(); as handle) {
              <strong>&#64;{{ handle }}</strong>
              @if (linkedAt(); as date) {
                <span class="muted">{{ 'profile.github.linkedOn' | t: { date: date } }}</span>
              }
            } @else {
              <span class="muted">{{ 'profile.github.notLinked' | t }}</span>
            }
          </p>

          @if (username()) {
            @if (!confirming()) {
              <generic-button
                variant="ghost"
                size="sm"
                [disabled]="busy()"
                (click)="confirmingChange.emit(true)"
              >
                {{ 'profile.github.unlink' | t }}
              </generic-button>
            }
          } @else {
            <generic-button variant="secondary" size="sm" [disabled]="busy()" (click)="link.emit()">
              {{ (busy() ? 'profile.github.linking' : 'profile.github.link') | t }}
            </generic-button>
          }
        </div>

        @if (confirming()) {
          <div class="confirm" role="group" aria-labelledby="profile-github-confirm">
            <p id="profile-github-confirm">
              {{ 'profile.github.confirm' | t: { handle: username() ?? '' } }}
            </p>
            <div class="confirm-actions">
              <generic-button
                variant="ghost"
                size="sm"
                [disabled]="busy()"
                (click)="confirmingChange.emit(false)"
              >
                {{ 'profile.github.cancel' | t }}
              </generic-button>
              <generic-button
                variant="danger"
                size="sm"
                [disabled]="busy()"
                (click)="unlink.emit()"
              >
                {{ (busy() ? 'profile.github.unlinking' : 'profile.github.confirmUnlink') | t }}
              </generic-button>
            </div>
          </div>
        }

        @if (error(); as message) {
          <generic-callout tone="danger">{{ message }}</generic-callout>
        }
      </section>
    </generic-card>
  `,
  styleUrl: '../profile-panel.css',
})
export class ProfileGithubPanelComponent {
  readonly username = input<string | undefined>(undefined);
  readonly linkedAt = input<string | null>(null);
  readonly busy = input(false);
  readonly confirming = input(false);
  readonly error = input<string | null>(null);

  readonly link = output<void>();
  readonly unlink = output<void>();
  readonly confirmingChange = output<boolean>();
}
