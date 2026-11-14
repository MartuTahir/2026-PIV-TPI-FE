import { ChangeDetectionStrategy, Component, computed, effect, inject, input } from '@angular/core';

import { GenericSkeleton } from '@2026-p4-fe/ui';

import { TPipe } from '../../../i18n';
import { HelpStepImageService } from '../help-step-image.service';
import { HelpStepImage } from '../help-steps.models';

// TODO(ui-kit#PENDING): replace with a kit component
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
  protected readonly crop = computed(() => {
    const image = this.image();
    if (this.mode() === 'full' || !image.zones.length)
      return { x: 0, y: 0, width: 100, height: 100 };
    const left = Math.max(0, Math.min(...image.zones.map(zone => zone.x)) - 10);
    const top = Math.max(0, Math.min(...image.zones.map(zone => zone.y)) - 10);
    const right = Math.min(100, Math.max(...image.zones.map(zone => zone.x + zone.width)) + 10);
    const bottom = Math.min(100, Math.max(...image.zones.map(zone => zone.y + zone.height)) + 10);
    return { x: left, y: top, width: right - left, height: bottom - top };
  });
  protected readonly preload = effect(() => this.images.preload(this.image().id));
}
