import {
  ChangeDetectionStrategy,
  Component,
  HostListener,
  signal,
  ViewEncapsulation,
} from '@angular/core';
import { RouterOutlet } from '@angular/router';

import { TPipe } from '../../../../core/i18n';
import { FeedbackToastComponent } from '../../ui/feedback-toast/feedback-toast.component';
import { RoadmapThemeComponent } from '../../ui/roadmap-theme/roadmap-theme.component';

/** Layout of the roadmap feature: outlet + desktop-only gate (RF-NFR-05). */
@Component({
  selector: 'app-roadmap-shell',
  imports: [RouterOutlet, RoadmapThemeComponent, FeedbackToastComponent, TPipe],
  templateUrl: './roadmap-shell.component.html',
  styleUrl: './roadmap-shell.component.css',
  encapsulation: ViewEncapsulation.None,
  host: { class: 'rm-scope' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RoadmapShellComponent {
  protected readonly isDesktop = signal(this.measure());

  @HostListener('window:resize')
  protected onResize(): void {
    this.isDesktop.set(this.measure());
  }

  private measure(): boolean {
    return window.innerWidth >= 1024;
  }
}
