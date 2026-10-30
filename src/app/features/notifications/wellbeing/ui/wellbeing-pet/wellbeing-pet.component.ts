import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { I18nPort } from '../../../../../core/i18n';
import {
  DEFAULT_PET,
  type StudentPet,
} from '../../../../challenges/theoretical-challenges/data-access/student-pet';
import { petArt } from '../../../../challenges/theoretical-challenges/ui/arcade-walkway/pet-art';

/** The student's pet, drawn with the same 2D idle sprites used by the theoretical challenges. */
@Component({
  selector: 'app-wellbeing-pet',
  standalone: true,
  template: `
    <div class="pet" role="img" [attr.aria-label]="ariaLabel()" [style]="spriteStyle()"></div>
  `,
  styles: `
    :host {
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .pet {
      width: var(--pet-size, 7rem);
      height: var(--pet-size, 7rem);
      background-repeat: no-repeat;
      background-position: left center;
      background-size: auto 100%;
      image-rendering: pixelated;
      animation: frames var(--duration, 0.72s) steps(var(--frames, 4)) infinite;
    }

    @keyframes frames {
      to {
        background-position-x: calc(-1 * var(--frames, 4) * var(--pet-size, 7rem));
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .pet {
        animation: none;
      }
    }

    @media (width <= 42rem) {
      .pet {
        --pet-size: 5.5rem;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WellbeingPetComponent {
  readonly pet = input.required<StudentPet>();

  private readonly i18n = inject(I18nPort);

  readonly art = computed(() => petArt(this.pet()) ?? petArt(DEFAULT_PET));
  readonly labelKey = computed(() => `arcadeAssets.pet.${this.pet().kind}`);
  readonly petLabel = computed(() => {
    this.i18n.lang();
    return this.i18n.t(this.labelKey());
  });
  readonly ariaLabel = computed(() => {
    this.i18n.lang();
    return this.i18n.t('wellbeing.pet.aria', { pet: this.petLabel() });
  });
  readonly spriteStyle = computed<Record<string, string>>(() => {
    const idle = this.art()?.idle;
    const style: Record<string, string> = {};
    if (!idle) {
      return style;
    }
    style['background-image'] = `url(${idle.image})`;
    style['--frames'] = String(idle.frames);
    style['--duration'] = `${idle.frames * 0.18}s`;
    return style;
  });
}
