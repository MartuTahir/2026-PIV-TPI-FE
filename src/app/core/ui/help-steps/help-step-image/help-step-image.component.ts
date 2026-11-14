import { ChangeDetectionStrategy, Component, computed, effect, inject, input } from '@angular/core';

import { GenericSkeleton } from '@2026-p4-fe/ui';

import { TPipe } from '../../../i18n';
import { HelpStepImageService } from '../help-step-image.service';
import { HelpStepImage, thumbnailCrop } from '../help-steps.models';

// TODO(ui-kit#445): replace with a kit component
@Component({
  selector: 'app-help-step-image',
  standalone: true,
  imports: [GenericSkeleton, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './help-step-image.component.html',
  styleUrl: './help-step-image.component.css',
})
export class HelpStepImageComponent {
  readonly image = input.required<HelpStepImage>();
  readonly mode = input<'thumbnail' | 'full'>('thumbnail');
  private readonly images = inject(HelpStepImageService);
  protected readonly source = computed(() => this.images.sources().get(this.image().id));
  protected readonly crop = computed(() => thumbnailCrop(this.image(), this.mode() === 'full'));
  /**
   * Downloads the image, and again when the service forgets it while it is still shown (its last
   * other holder let go): the effect follows only this image's state, not the whole map.
   */
  protected readonly preload = effect(() => {
    if (this.source() === undefined) this.images.preload(this.image().id);
  });
}
