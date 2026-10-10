import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Student-facing join links. Renders only the networks that have a URL. */
@Component({
  selector: 'app-external-group-links',
  standalone: true,
  template: `
    @if (telegramUrl() || discordUrl()) {
      <section class="links" aria-label="Grupos externos del curso">
        <h3 class="links__title">Grupos del curso</h3>
        <div class="links__actions">
          @if (telegramUrl(); as telegram) {
            <a class="links__join" [href]="telegram" target="_blank" rel="noopener noreferrer">
              Unirme a Telegram
            </a>
          }
          @if (discordUrl(); as discord) {
            <a class="links__join" [href]="discord" target="_blank" rel="noopener noreferrer">
              Unirme a Discord
            </a>
          }
        </div>
      </section>
    }
  `,
  styles: `
    .links {
      display: grid;
      gap: 0.75rem;
    }

    .links__title {
      margin: 0;
      color: var(--tpi-text, #1a1a2e);
    }

    .links__actions {
      display: flex;
      flex-wrap: wrap;
      gap: 0.75rem;
    }

    .links__join {
      display: inline-flex;
      align-items: center;
      padding: 0.5rem 0.75rem;
      border: 1px solid var(--tpi-border, #e5e7eb);
      border-radius: var(--radius-control, 0.375rem);
      background: var(--tpi-surface, #fff);
      color: var(--tpi-primary, #0c2e32);
      text-decoration: none;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ExternalGroupLinksComponent {
  readonly telegramUrl = input<string | null>(null);
  readonly discordUrl = input<string | null>(null);
}
