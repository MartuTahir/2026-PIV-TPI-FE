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
import { firstValueFrom } from 'rxjs';
import { GenericButton, GenericModal } from '@2026-p4-fe/ui';
import { OverlayFocusDirective } from '../../a11y/overlay-focus.directive';
import { AuthService } from '../../auth/auth.service';
import { I18nPort, TPipe } from '../../i18n';
import { ToastService } from '../../services/toast.service';
import {
  type AvatarModularConfig,
  sanitizeModularConfig,
} from '../../../features/harbor/data-access/avatar-config';
import { AvatarModularService } from '../../../features/harbor/data-access/avatar-modular.service';
import { HarborAvatarHudComponent } from '../../../features/harbor/ui/harbor-avatar-hud/harbor-avatar-hud.component';
import { MentorPreviewComponent } from '../../../features/roadmap/ui/mentor-preview/mentor-preview.component';
import { ProfessorCharacterService } from '../../../features/roadmap/data-access/professor-character/professor-character.service';

/**
 * Rapid-access character editor modal allowing teachers (and authorized users)
 * to customize their avatar look, class, equipment, pets and wandering dialogue from anywhere.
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
  styles: [
    `
      app-character-modal {
        display: contents;
      }

      generic-modal.character-modal {
        --bg-surface: var(--bg-card);
        --bg-surface-alt: var(--bg-app);
        --accent-primary: var(--accent-gold);
        --accent-primary-fill: var(--accent-gold-fill);
        --text-muted: color-mix(in srgb, var(--text-primary) 70%, transparent);
        --hud-card-min-width: 8.5rem;
        --hud-card-height: 3.75rem;
        --hud-card-gap: var(--space-2);
        --hud-card-padding: var(--space-2);
        --hud-card-font-size: var(--fs-small);
      }

      /* Modal window frame with balanced proportions */
      generic-modal.character-modal .panel {
        width: min(62rem, calc(100vw - var(--space-4) * 2));
        height: min(39rem, calc(100dvh - var(--space-4) * 2));
        max-height: calc(100dvh - var(--space-4) * 2);
        display: flex;
        flex-direction: column;
        box-shadow: var(--shadow-card);
        background-color: var(--bg-surface);
      }

      generic-modal.character-modal .tpi-modal-head {
        padding: var(--space-3) var(--space-4);
        border-bottom: 1px solid var(--border-subtle);
        background: var(--bg-surface);
      }

      generic-modal.character-modal .tpi-modal-body {
        flex: 1 1 auto;
        min-height: 0;
        padding: var(--space-3) var(--space-4);
        overflow: hidden;
        display: flex;
        flex-direction: column;
        gap: 0;
      }

      .character-modal-body {
        flex: 1 1 auto;
        min-height: 0;
        height: 100%;
        display: flex;
        flex-direction: column;
      }

      /* Two-column wardrobe studio layout */
      generic-modal.character-modal .character-modal-hud.embedded {
        flex: 1 1 auto;
        min-height: 0;
        height: 100%;
        display: grid;
        grid-template-columns: minmax(0, 1fr) minmax(0, 1.35fr);
        grid-template-rows: auto minmax(0, 1fr);
        gap: var(--space-3);
      }

      /* Top category rail: solid segmented navigation bar */
      generic-modal.character-modal app-hud-category-rail {
        grid-area: 1 / 1 / 2 / -1;
        width: 100%;
      }

      .character-modal .hud-rail.inline {
        display: flex;
        gap: var(--space-2);
        padding: var(--space-1);
        background: var(--bg-surface-alt);
        border: 1px solid var(--border-subtle);
        border-radius: var(--radius-card);
        box-sizing: border-box;
        backdrop-filter: none;
      }

      .character-modal .hud-rail.inline .hud-rail-tab {
        flex: 1 1 0;
        min-height: 2.75rem;
        padding: 0 var(--space-2);
        font-size: var(--fs-small);
        font-weight: 600;
        border-radius: var(--radius-control);
        border: 1px solid transparent;
        background: transparent;
        color: var(--text-muted);
        justify-content: center;
        transition: all 0.16s ease;
        backdrop-filter: none;
      }

      .character-modal .hud-rail.inline .hud-rail-tab:hover {
        background: color-mix(in srgb, var(--bg-surface) 60%, transparent);
        color: var(--text-primary);
        border-color: var(--border-subtle);
      }

      .character-modal .hud-rail.inline .hud-rail-tab.is-active {
        background: color-mix(in srgb, var(--accent-gold) 18%, var(--bg-surface));
        border-color: var(--accent-gold);
        color: var(--accent-gold);
        box-shadow: none;
      }

      /* 3D Preview Stage (Left): dedicated solid studio */
      .character-modal .hud-editor-preview {
        position: relative;
        display: flex;
        align-items: center;
        justify-content: center;
        border-radius: var(--radius-card);
        background: var(--bg-surface-alt);
        border: 1px solid var(--border-subtle);
        box-shadow: none;
        backdrop-filter: none;
        overflow: hidden;
        height: 100%;
        min-height: 0;
      }

      .character-modal-preview {
        position: relative;
        z-index: 1;
        display: block;
        width: 100%;
        height: 100%;
        min-height: 0;
      }

      /* Customization Tray (Right): solid catalog panel */
      generic-modal.character-modal .hud-tray {
        grid-area: 2 / 2;
        display: flex;
        flex-direction: column;
        gap: var(--space-2);
        background: var(--bg-surface-alt);
        border: 1px solid var(--border-subtle);
        border-radius: var(--radius-card);
        padding: var(--space-3);
        box-sizing: border-box;
        box-shadow: none;
        backdrop-filter: none;
        min-height: 0;
        height: 100%;
      }

      /* Subtabs and color swatches */
      .character-modal .hud-tray-head.compact {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: var(--space-2);
        padding-bottom: var(--space-2);
        border-bottom: 1px solid var(--border-subtle);
        flex-wrap: wrap;
      }

      .character-modal .hud-tray-head.compact .hud-subtabs {
        display: flex;
        align-items: center;
        gap: var(--space-1);
        flex-wrap: wrap;
      }

      .character-modal .hud-tray-head.compact .hud-chip {
        min-height: 2.25rem;
        padding: 0.4rem 0.95rem;
        font-size: var(--fs-small);
        font-weight: 600;
        border-radius: 999px;
        background: var(--bg-surface);
        border: 1px solid var(--border-subtle);
        color: var(--text-muted);
        backdrop-filter: none;
        transition: all 0.15s ease;
      }

      .character-modal .hud-tray-head.compact .hud-chip:hover {
        background: color-mix(in srgb, var(--bg-surface) 80%, var(--accent-gold) 10%);
        color: var(--text-primary);
        border-color: color-mix(in srgb, var(--accent-gold) 40%, transparent);
      }

      .character-modal .hud-tray-head.compact .hud-chip.is-active {
        background: color-mix(in srgb, var(--accent-gold) 18%, var(--bg-surface));
        border-color: var(--accent-gold);
        color: var(--accent-gold);
        box-shadow: none;
      }

      .character-modal .hud-tray-head.compact .hud-swatches {
        display: flex;
        align-items: center;
        gap: var(--space-2);
        flex-wrap: wrap;
      }

      .character-modal button.hud-swatch {
        width: 1.75rem;
        height: 1.75rem;
        min-width: 1.75rem;
        border-width: 2px;
      }

      .character-modal .hud-custom-color {
        width: 1.75rem;
        height: 1.75rem;
      }

      /* Options Carousel & Scroller */
      generic-modal.character-modal app-hud-option-carousel {
        flex: 1 1 0;
        min-height: 0;
        height: 100%;
      }

      .character-modal .hud-carousel.compact {
        flex: 1 1 auto;
        min-height: 0;
        height: 100%;
      }

      .character-modal .compact .hud-scroller {
        flex: 1 1 auto;
        height: 100%;
        min-height: 0;
        padding: var(--space-1);
      }

      /* Grid of options: spacious solid cards with full readable labels */
      generic-modal.character-modal .compact .hud-cards {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(var(--hud-card-min-width), 1fr));
        grid-auto-rows: var(--hud-card-height);
        gap: var(--hud-card-gap);
        padding: var(--space-1);
        align-content: start;
      }

      generic-modal.character-modal .compact button.hud-item-card {
        height: 100%;
        min-height: var(--hud-card-height);
        width: 100%;
        padding: var(--hud-card-padding);
        border-radius: var(--radius-control);
        background: var(--bg-surface);
        border: 1px solid var(--border-subtle);
        color: var(--text-secondary);
        display: flex;
        align-items: center;
        justify-content: center;
        text-align: center;
        backdrop-filter: none;
        box-shadow: none;
        transition: all 0.16s ease;
        box-sizing: border-box;
      }

      generic-modal.character-modal .compact button.hud-item-card:hover {
        background: color-mix(in srgb, var(--bg-surface) 85%, var(--accent-gold) 15%);
        border-color: color-mix(in srgb, var(--accent-gold) 60%, transparent);
        color: var(--text-primary);
        transform: translateY(-1px);
      }

      generic-modal.character-modal .compact button.hud-item-card.is-selected {
        background: color-mix(in srgb, var(--accent-gold) 20%, var(--bg-surface));
        border: 2px solid var(--accent-gold);
        color: var(--accent-gold);
        font-weight: 700;
        box-shadow: none;
        transform: none;
      }

      generic-modal.character-modal .compact .hud-item-label {
        font-size: var(--hud-card-font-size);
        font-weight: 600;
        line-height: 1.25;
        white-space: normal;
        overflow-wrap: normal;
        word-break: normal;
        hyphens: none;
        text-align: center;
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
      }

      /* Compact, slim footer bar without empty vertical padding */
      generic-modal.character-modal .panel .tpi-modal-foot {
        padding: var(--space-2) var(--space-4);
        background: var(--bg-surface);
        border-top: 1px solid var(--border-subtle);
        min-height: auto;
      }

      .character-modal-footer {
        display: flex;
        align-items: center;
        justify-content: space-between;
        width: 100%;
        gap: var(--space-3);
        padding: 0;
      }

      .character-modal-feedback {
        display: flex;
        align-items: center;
        gap: var(--space-2);
        min-height: 1.5rem;
        font-size: var(--fs-small);
        font-weight: 500;
        color: var(--accent-success);
      }

      .character-modal-feedback svg {
        width: 16px;
        height: 16px;
      }

      .character-modal-actions {
        display: flex;
        align-items: center;
        gap: var(--space-2);
      }
    `,
  ],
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
          [showDialogues]="true"
          [dialogues]="draftDialogues()"
          (dialoguesChange)="updateDialogues($event)"
          (configChange)="updateDraft($event)"
        >
          @if (open()) {
            <app-mentor-preview
              avatarPreview
              class="character-modal-preview"
              [avatarConfig]="draft()"
              [framing]="1.45"
              [name]="name()"
              [transparent]="true"
            />
          }
        </app-harbor-avatar-hud>
        <div class="character-modal-footer">
          @if (applied()) {
            <span class="character-modal-applied" role="status" aria-live="polite">
              {{ 'worldMenu.avatarApplied' | t }}
            </span>
          }
          <generic-button
            [variant]="'secondary'"
            (clicked)="close()"
            (click)="close()"
            [attr.aria-label]="'common.actions.cancel' | t"
          >
            {{ 'common.actions.cancel' | t }}
          </generic-button>
          <generic-button
            [variant]="'primary'"
            [disabled]="!dirty()"
            (clicked)="save()"
            (click)="save()"
            [attr.aria-label]="'worldMenu.saveAvatar' | t"
          >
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
  protected readonly professorCharacter = inject(ProfessorCharacterService);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly toast = inject(ToastService, { optional: true });
  private readonly i18n = inject(I18nPort, { optional: true });

  protected readonly name = computed(() => {
    const user = this.auth.currentUser();
    return user ? `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim() : '';
  });

  protected readonly draft = signal<AvatarModularConfig>(
    sanitizeModularConfig(this.avatars.read()),
  );
  protected readonly saved = signal<AvatarModularConfig>(this.draft());
  protected readonly draftDialogues = signal<string[]>([]);
  protected readonly savedDialogues = signal<string[]>([]);
  protected readonly loaded = signal(false);
  protected readonly applied = signal(false);

  readonly dirty = computed(() => {
    const avatarChanged = JSON.stringify(this.saved()) !== JSON.stringify(this.draft());
    const dialoguesChanged =
      JSON.stringify(this.savedDialogues()) !== JSON.stringify(this.draftDialogues());
    return avatarChanged || dialoguesChanged;
  });

  constructor() {
    effect(() => {
      if (this.open()) {
        this.applied.set(false);
        void this.loadCharacter();
      }
    });
  }

  private async loadCharacter(): Promise<void> {
    try {
      await this.avatars.load();
      if (this.destroyRef.destroyed) return;
      const localConfig = sanitizeModularConfig(this.avatars.read());
      this.saved.set(localConfig);
      if (!this.dirty()) {
        this.draft.set(localConfig);
      }

      // i18n-exempt: default professor dialogue template
      const defaultFirstLine = this.name() ? `Hola, soy ${this.name()}` : 'Hola';
      const profData = await firstValueFrom(this.professorCharacter.getMyCharacter()).catch(
        () => null,
      );
      if (this.destroyRef.destroyed) return;

      if (profData) {
        if (profData.avatar) {
          const remoteConfig = sanitizeModularConfig(profData.avatar);
          this.saved.set(remoteConfig);
          if (!this.dirty()) {
            this.draft.set(remoteConfig);
          }
        }
        const dialogues =
          profData.dialogues && profData.dialogues.length > 0
            ? profData.dialogues
            : [defaultFirstLine];
        this.savedDialogues.set([...dialogues]);
        if (!this.dirty()) {
          this.draftDialogues.set([...dialogues]);
        }
      } else {
        this.savedDialogues.set([defaultFirstLine]);
        if (!this.dirty()) {
          this.draftDialogues.set([defaultFirstLine]);
        }
      }
      this.loaded.set(true);
    } catch {
      if (!this.destroyRef.destroyed) this.loaded.set(true);
    }
  }

  protected updateDraft(config: AvatarModularConfig): void {
    this.draft.set(sanitizeModularConfig(config));
    this.applied.set(false);
  }

  protected updateDialogues(dialogues: string[]): void {
    this.draftDialogues.set(dialogues);
    this.applied.set(false);
  }

  save(): void {
    if (!this.dirty()) return;
    const config = this.avatars.save(this.draft());
    this.draft.set(config);
    this.saved.set(config);
    this.avatars.flush();

    const dialoguesToSave = this.draftDialogues()
      .map(d => d.trim())
      .filter(Boolean);
    // i18n-exempt: default professor dialogue template
    const fallbackDialogues =
      dialoguesToSave.length > 0
        ? dialoguesToSave
        : [this.name() ? `Hola, soy ${this.name()}` : 'Hola'];
    this.draftDialogues.set(fallbackDialogues);
    this.savedDialogues.set([...fallbackDialogues]);

    this.professorCharacter.saveMyCharacter(config, fallbackDialogues).subscribe({
      next: () => {
        this.applied.set(true);
        this.avatarChanged.emit();
      },
      error: () => {
        this.toast?.error(this.i18n?.t('common.errors.generic') ?? 'Error al guardar');
      },
    });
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
    this.draftDialogues.set([...this.savedDialogues()]);
    this.applied.set(false);
  }
}
