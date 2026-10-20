import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { NpcCharacter } from '../../domain/npc/npc-dialogue';
import type { MentorLook } from '../../domain/npc/mentor-look';
import { DEFAULT_MENTOR_LOOK } from '../../domain/npc/mentor-look';

@Component({
  selector: 'app-npc-portrait',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="npc-portrait-frame" [attr.aria-hidden]="'true'">
      @if (isLibrarian()) {
        <!-- Mentor (Hernán) custom portrait reflecting hair style, hair color, beard and beard color -->
        <svg
          class="npc-portrait-svg"
          viewBox="0 0 32 32"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <!-- Background / Vignette inside circle -->
          <circle cx="16" cy="16" r="16" fill="var(--bg-surface-alt, #1f2937)" />

          <!-- Mage Robe Collar / Shoulders -->
          <path d="M7 32 C7 24 10 21 16 21 C22 21 25 24 25 32 Z" fill="#4338ca" />
          <path d="M12 21 L16 26 L20 21 Z" fill="#6366f1" />

          <!-- Head Base (Skin) -->
          <circle cx="16" cy="16" r="6" fill="#fcd34d" />

          <!-- Eyes -->
          <circle cx="14" cy="15.5" r="0.8" fill="#1e1b4b" />
          <circle cx="18" cy="15.5" r="0.8" fill="#1e1b4b" />

          <!-- Beard if active -->
          @if (mentorLook().beard) {
            <path
              d="M11 16 C11 22 21 22 21 16 C20 19 12 19 11 16 Z"
              [attr.fill]="mentorLook().beardColor"
            />
            <!-- Mustache detail -->
            <path
              d="M13.5 17.5 C14.5 18 17.5 18 18.5 17.5 C17 17 15 17 13.5 17.5 Z"
              [attr.fill]="mentorLook().beardColor"
            />
          }

          <!-- Hair by style -->
          @if (mentorLook().hair === 'short') {
            <!-- Short hair -->
            <path
              d="M10 14 C10 9 22 9 22 14 C21 11 11 11 10 14 Z"
              [attr.fill]="mentorLook().hairColor"
            />
          } @else if (mentorLook().hair === 'long') {
            <!-- Long hair hanging on sides -->
            <path
              d="M10 14 C10 9 22 9 22 14 C22 19 21 21 20 21 C20 18 21 13 19 12 C13 12 11 18 12 21 C11 21 10 19 10 14 Z"
              [attr.fill]="mentorLook().hairColor"
            />
          }

          <!-- Mage Wizard Hat -->
          <path
            d="M9 13.5 Q16 11.5 23 13.5 Q16 12 9 13.5 Z"
            fill="#4f46e5"
            stroke="#3730a3"
            stroke-width="0.5"
          />
          <path d="M11 13 L16 3 L21 13 Q16 11 11 13 Z" fill="#4338ca" />
          <path d="M12.5 11.5 Q16 10 19.5 11.5 L19.8 12.8 Q16 11.3 12.2 12.8 Z" fill="#f59e0b" />
          <!-- Star / Moon crest on wizard hat -->
          <polygon
            points="16,6.5 16.7,8 18.3,8.2 17,9.3 17.4,10.9 16,10 14.6,10.9 15,9.3 13.7,8.2 15.3,8"
            fill="#fef08a"
          />
        </svg>
      } @else if (character()?.kind === 'alien') {
        <svg
          class="npc-portrait-svg"
          viewBox="0 0 32 32"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <circle cx="16" cy="16" r="16" fill="var(--bg-surface-alt, #1f2937)" />
          <path d="M8 32 C8 25 12 22 16 22 C20 22 24 25 24 32 Z" fill="#047857" />
          <!-- Alien Head -->
          <ellipse cx="16" cy="15" rx="7.5" ry="9" fill="#10b981" />
          <!-- Big Dark Eyes -->
          <ellipse cx="13" cy="14" rx="2.5" ry="3.5" transform="rotate(-15 13 14)" fill="#064e3b" />
          <ellipse cx="19" cy="14" rx="2.5" ry="3.5" transform="rotate(15 19 14)" fill="#064e3b" />
          <circle cx="12.5" cy="13" r="0.8" fill="#a7f3d0" />
          <circle cx="18.5" cy="13" r="0.8" fill="#a7f3d0" />
          <!-- Antennae -->
          <path d="M16 7 L16 3" stroke="#10b981" stroke-width="1.5" stroke-linecap="round" />
          <circle cx="16" cy="3" r="2" fill="#34d399" />
        </svg>
      } @else if (character()?.kind === 'astronaut') {
        <svg
          class="npc-portrait-svg"
          viewBox="0 0 32 32"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <circle cx="16" cy="16" r="16" fill="var(--bg-surface-alt, #1f2937)" />
          <!-- Helmet Body -->
          <path d="M8 32 C8 24 11 21 16 21 C21 21 24 24 24 32 Z" fill="#e2e8f0" />
          <circle cx="16" cy="14" r="8" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.5" />
          <!-- Visor -->
          <rect x="10.5" y="10" width="11" height="7" rx="3.5" fill="#0284c7" />
          <path
            d="M12 11 Q16 11.5 19 12"
            stroke="#bae6fd"
            stroke-width="1"
            stroke-linecap="round"
          />
        </svg>
      } @else if (character()?.kind === 'mech') {
        <svg
          class="npc-portrait-svg"
          viewBox="0 0 32 32"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <circle cx="16" cy="16" r="16" fill="var(--bg-surface-alt, #1f2937)" />
          <!-- Mech Torso -->
          <path d="M9 32 C9 24 12 21 16 21 C20 21 23 24 23 32 Z" fill="#475569" />
          <!-- Mech Head (Chiseled) -->
          <rect
            x="10"
            y="9"
            width="12"
            height="11"
            rx="2"
            fill="#64748b"
            stroke="#334155"
            stroke-width="1"
          />
          <!-- Eye Visor strip -->
          <rect x="12" y="12.5" width="8" height="3" rx="1.5" fill="#f59e0b" />
          <!-- Bolt / ear accents -->
          <rect x="8.5" y="13" width="1.5" height="3" rx="0.5" fill="#94a3b8" />
          <rect x="22" y="13" width="1.5" height="3" rx="0.5" fill="#94a3b8" />
          <!-- Antenna -->
          <path d="M16 9 L16 5" stroke="#94a3b8" stroke-width="1.5" />
          <circle cx="16" cy="4.5" r="1.5" fill="#ef4444" />
        </svg>
      } @else {
        <!-- Fallback emoji or adventurer -->
        <span class="npc-portrait-emoji">{{ character()?.emoji ?? fallbackEmoji() }}</span>
      }
    </div>
  `,
  styles: `
    :host {
      display: inline-flex;
      vertical-align: middle;
      line-height: 1;
    }

    .npc-portrait-frame {
      width: 2.5rem;
      height: 2.5rem;
      border-radius: 9999px;
      overflow: hidden;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border: 1.5px solid color-mix(in srgb, var(--accent-primary) 30%, transparent);
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.2);
      background: var(--bg-surface-alt);
      flex-shrink: 0;
    }

    .npc-portrait-svg {
      width: 100%;
      height: 100%;
      display: block;
    }

    .npc-portrait-emoji {
      font-size: 1.25rem;
      line-height: 1;
    }
  `,
})
export class NpcPortraitComponent {
  readonly character = input<NpcCharacter | null>(null);
  readonly look = input<MentorLook | null>(null);
  readonly fallbackEmoji = input('🧙');

  protected readonly isLibrarian = computed(() => {
    const c = this.character();
    return (
      c?.kind === 'adventurer' || c?.name === 'npc.name.archibaldo' || (!c && !this.fallbackEmoji())
    );
  });

  protected readonly mentorLook = computed<MentorLook>(() => {
    return this.look() ?? DEFAULT_MENTOR_LOOK;
  });
}
