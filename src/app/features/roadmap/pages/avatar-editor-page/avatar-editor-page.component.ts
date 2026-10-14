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
 * "Mis cursos" and ESC navigate back to My courses (`/courses`).
 */
@Component({
  selector: 'app-avatar-editor-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvatarPanelComponent, RouterLink, GenericButton, TPipe],
  styleUrl: './avatar-editor-page.component.css',
  templateUrl: './avatar-editor-page.component.html',
})
export class AvatarEditorPageComponent {
  private readonly router = inject(Router);

  protected back(): void {
    void this.router.navigate(['/courses']);
  }
}
