import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import {
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericPopover,
  GenericSkeleton,
  GenericStatusIcon,
  GenericSwitch,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { ToastService } from '../../../../core/services/toast.service';
import { FunctionModelsService } from '../../../admin/slices/10-llm-models/data-access/function-models.service';

/**
 * Switch of the course @agente (2026-10-22): the teacher decides whether the agent answers the
 * mentions of the course channel and the forums. It answers only with the course material
 * that every student can see, and it is off until the teacher turns it on.
 */
@Component({
  selector: 'app-course-agent-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericPopover,
    GenericSkeleton,
    GenericStatusIcon,
    GenericSwitch,
    TPipe,
  ],
  templateUrl: './course-agent-panel.component.html',
  styleUrl: './course-agent-panel.component.css',
})
export class CourseAgentPanelComponent {
  private readonly models = inject(FunctionModelsService);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nPort);
  private readonly destroyRef = inject(DestroyRef);

  readonly courseId = input.required<string>();

  /** The explanation of the agent lives in an info popover next to the title. */
  readonly helpOpen = signal(false);

  readonly setting = this.models.courseAgentResource(() => this.courseId());

  /** True while a change is being saved. */
  readonly saving = signal(false);

  /** Turns the agent on or off; a failure puts the previous value back. */
  setEnabled(enabled: boolean): void {
    if (this.setting.isLoading() || this.saving()) {
      return;
    }
    const courseId = this.courseId();
    const previous = this.setting.value();
    this.saving.set(true);
    this.setting.set({ ...previous, enabled });
    this.models
      .setCourseAgent(courseId, enabled)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: saved => {
          this.saving.set(false);
          // The panel may have moved to another course while this one was saving.
          if (this.courseId() === courseId) {
            this.setting.set(saved);
          }
          this.toast.success(
            this.i18n.t(
              enabled ? 'courses.aiSettings.agent.turnedOn' : 'courses.aiSettings.agent.turnedOff',
            ),
          );
        },
        error: () => {
          this.saving.set(false);
          if (this.courseId() === courseId) {
            this.setting.set(previous);
          }
          this.toast.error(this.i18n.t('courses.aiSettings.agent.saveError'));
        },
      });
  }

  retry(): void {
    this.setting.reload();
  }
}
