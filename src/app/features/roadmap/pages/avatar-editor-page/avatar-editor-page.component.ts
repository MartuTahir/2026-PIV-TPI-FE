import { ChangeDetectionStrategy, Component, inject } from '@angular/core';

import { TPipe } from '../../../../core/i18n';
import { Router, RouterLink } from '@angular/router';
import { AvatarPanelComponent } from '../../ui/avatar-panel/avatar-panel.component';

import { GenericButton } from '@2026-p4-fe/ui';

/**
 * Avatar customization page (3D). It embeds the same editor that the map opens as a modal
 * (`AvatarPanelComponent` with `inline`), so the selection covers the exact groups and
 * values of the 3D world and the live preview uses the real WebGL character. Every change
 * saves instantly to the same `modular_character_config` key that the world reads.
 *
 * "Al mapa" and ESC navigate back to the student map.
 */
@Component({
  selector: 'app-avatar-editor-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvatarPanelComponent, RouterLink, GenericButton, TPipe],
  styles: `
    :host {
      display: block;
      padding: 1.5rem;
    }
    .avatar-bar {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      margin-bottom: 1.25rem;
    }
    .avatar-title {
      margin: 0;
    }
    .back-icon {
      width: 1rem;
      height: 1rem;
      fill: none;
      stroke: currentcolor;
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
  `,
  template: `
    <div class="avatar-bar">
      <generic-button variant="ghost" size="sm" routerLink="/roadmap/student">
        <svg class="back-icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="m15 6-6 6 6 6" />
        </svg>
        {{ 'avatarEditor.toMap' | t }}
      </generic-button>
      <h2 class="avatar-title">{{ 'avatarEditor.title' | t }}</h2>
    </div>

    <app-avatar-panel (closed)="back()" />
  `,
})
export class AvatarEditorPageComponent {
  private readonly router = inject(Router);

  protected back(): void {
    void this.router.navigate(['/roadmap/student']);
  }
}
