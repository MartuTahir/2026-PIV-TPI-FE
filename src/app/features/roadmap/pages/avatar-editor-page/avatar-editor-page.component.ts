import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AvatarPanelComponent } from '../../ui/avatar-panel/avatar-panel.component';

import { GenericButton } from '@2026-p4-fe/ui';

/**
 * Avatar customization page (3D). It embeds the same editor that the map opens as a modal
 * (`AvatarPanelComponent` with `inline`), so the selection covers the exact groups and
 * values of the 3D world and the live preview uses the real WebGL character. Every change
 * saves instantly to the same `modular_character_config` key that the world reads.
 *
 * "◀ AL MAPA" and ESC navigate back to the student map.
 */
@Component({
  selector: 'app-avatar-editor-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvatarPanelComponent, RouterLink, GenericButton],
  styles: `
    :host {
      display: block;
      padding: 1.5rem;
    }
    .avatar-bar {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      margin-bottom: 1rem;
    }
    .avatar-title {
      font-size: 1.5rem;
      color: var(--accent-primary);
    }
  `,
  template: `
    <div class="avatar-bar">
      <generic-button variant="gold" size="sm" routerLink="/roadmap/student">
        ◀ AL MAPA
      </generic-button>
      <h2 class="avatar-title title-font">Tu personaje</h2>
    </div>

    <app-avatar-panel [inline]="true" (closed)="back()" />
  `,
})
export class AvatarEditorPageComponent {
  private readonly router = inject(Router);

  protected back(): void {
    void this.router.navigate(['/roadmap/student']);
  }
}
