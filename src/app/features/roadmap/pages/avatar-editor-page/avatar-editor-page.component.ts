import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  OnInit,
  inject,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';

import { GenericSpinner } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { AvatarModularService } from '../../engine/avatar-modular.service';
import { AvatarPanelComponent } from '../../ui/avatar-panel/avatar-panel.component';

/**
 * Avatar customization page (3D). It embeds the same panel the harbor editor uses, so the
 * selection covers the exact groups and values of the 3D world and the live preview uses the
 * real WebGL character.
 *
 * The avatar is global: the page loads the student's one before rendering the panel, so it
 * always starts with what the backend has, and every change is saved to the same global avatar.
 *
 * ESC (the panel `closed` output) navigates back to My courses (`/courses`).
 */
@Component({
  selector: 'app-avatar-editor-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvatarPanelComponent, GenericSpinner, TPipe],
  styleUrl: './avatar-editor-page.component.css',
  templateUrl: './avatar-editor-page.component.html',
})
export class AvatarEditorPageComponent implements OnInit, OnDestroy {
  private readonly router = inject(Router);
  private readonly avatarModular = inject(AvatarModularService);

  /** The panel mounts only after the global avatar is loaded, so it starts with the server copy. */
  protected readonly ready = signal(false);

  ngOnInit(): void {
    void this.load();
  }

  protected back(): void {
    void this.router.navigate(['/courses']);
  }

  /**
   * Uploads the last change right away: the panel saves debounced, and the world reads the backend
   * when it is entered, so a pending write would leave the previous avatar on screen.
   */
  ngOnDestroy(): void {
    this.avatarModular.flush();
  }

  private async load(): Promise<void> {
    await this.avatarModular.load();
    this.ready.set(true);
  }
}
