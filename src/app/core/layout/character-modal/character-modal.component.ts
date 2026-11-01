import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ViewEncapsulation,
  computed,
  effect,
  inject,
  model,
  output,
  signal,
} from '@angular/core';
import { GenericButton, GenericModal } from '@2026-p4-fe/ui';
import { OverlayFocusDirective } from '../../a11y/overlay-focus.directive';
import { AuthService } from '../../auth/auth.service';
import { TPipe } from '../../i18n';
import {
  type AvatarModularConfig,
  sanitizeModularConfig,
} from '../../../features/harbor/data-access/avatar-config';
import { AvatarModularService } from '../../../features/harbor/data-access/avatar-modular.service';
import { HarborAvatarHudComponent } from '../../../features/harbor/ui/harbor-avatar-hud/harbor-avatar-hud.component';
import { DEFAULT_MENTOR_LOOK } from '../../../features/roadmap/domain/npc/mentor-look';
import { MentorPreviewComponent } from '../../../features/roadmap/ui/mentor-preview/mentor-preview.component';

/**
 * Rapid-access character editor modal allowing teachers (and authorized users)
 * to customize their avatar look, class, equipment and pets from anywhere.
 */
@Component({
  selector: 'app-character-modal',
  standalone: true,
  imports: [
    GenericButton,
    GenericModal,
    HarborAvatarHudComponent,
    MentorPreviewComponent,
    OverlayFocusDirective,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  styleUrl: './character-modal.component.css',
  template: `
    <generic-modal
      class="character-modal rm-dark"
      [open]="open()"
      (openChange)="handleOpenChange($event)"
      [title]="'navbar.account.character' | t"
      [closeLabel]="'common.actions.close' | t"
      size="lg"
    >
      <div class="character-modal-body">
        <app-harbor-avatar-hud
          class="character-modal-hud"
          [embedded]="true"
          [config]="draft()"
          (configChange)="updateDraft($event)"
        >
          @if (open()) {
            <app-mentor-preview
              avatarPreview
              class="character-modal-preview"
              [look]="previewLook"
              [avatarConfig]="draft()"
              [framing]="1.45"
              [name]="name()"
              [transparent]="true"
            />
          }
        </app-harbor-avatar-hud>
      </div>

      <div footer class="character-modal-footer">
        <div class="character-modal-feedback" role="status">
          @if (applied()) {
            <svg
              class="tpi-icon"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2.5"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <polyline points="20 6 9 17 4 12" />
            </svg>
            <span>{{ 'worldMenu.avatarApplied' | t }}</span>
          }
        </div>
        <div class="character-modal-actions">
          <generic-button size="sm" variant="secondary" (click)="close()">
            {{ 'common.actions.close' | t }}
          </generic-button>
          <generic-button size="sm" variant="primary" [disabled]="!dirty()" (click)="save()">
            {{ 'worldMenu.saveAvatar' | t }}
          </generic-button>
        </div>
      </div>
    </generic-modal>
  `,
})
export class CharacterModalComponent {
  readonly open = model(false);
  readonly avatarChanged = output<void>();

  protected readonly avatars = inject(AvatarModularService);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly previewLook = DEFAULT_MENTOR_LOOK;
  protected readonly name = computed(() => {
    const user = this.auth.currentUser();
    return user ? `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim() : '';
  });

  protected readonly draft = signal<AvatarModularConfig>(
    sanitizeModularConfig(this.avatars.read()),
  );
  protected readonly saved = signal<AvatarModularConfig>(this.draft());
  protected readonly loaded = signal(false);
  protected readonly applied = signal(false);

  readonly dirty = computed(() => JSON.stringify(this.saved()) !== JSON.stringify(this.draft()));

  constructor() {
    effect(() => {
      if (this.open()) {
        this.applied.set(false);
        void this.avatars
          .load()
          .then(() => {
            if (this.destroyRef.destroyed) return;
            const config = sanitizeModularConfig(this.avatars.read());
            this.saved.set(config);
            if (!this.dirty()) this.draft.set(config);
            this.loaded.set(true);
          })
          .catch(() => {
            if (!this.destroyRef.destroyed) this.loaded.set(true);
          });
      }
    });
  }

  protected updateDraft(config: AvatarModularConfig): void {
    this.draft.set(sanitizeModularConfig(config));
    this.applied.set(false);
  }

  save(): void {
    if (!this.dirty()) return;
    const config = this.avatars.save(this.draft());
    this.draft.set(config);
    this.saved.set(config);
    this.avatars.flush();
    this.applied.set(true);
    this.avatarChanged.emit();
  }

  handleOpenChange(isOpen: boolean): void {
    if (!isOpen) {
      this.close();
    } else {
      this.open.set(true);
    }
  }

  close(): void {
    this.open.set(false);
    this.draft.set(this.saved());
    this.applied.set(false);
  }
}
