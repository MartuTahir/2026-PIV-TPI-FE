import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import {
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericCheckbox,
  GenericConfirmModal,
  GenericEmptyState,
  GenericInput,
  GenericSegmented,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { ErrorStateComponent } from '../../../../core/ui/error-state/error-state.component';
import { CohortGroupsService } from '../../../courses/data-access/cohort-groups.service';
import { CourseRoadmapsService } from '../../data-access/course-roadmaps/course-roadmaps.service';
import type { CourseRoadmap } from '../../data-access/course-roadmaps/course-roadmaps.models';
import { groupUncoveredMessage } from '../../data-access/course-roadmaps/course-roadmaps-error-message';
import { RoadmapApiError } from '../../data-access/roadmap-http/http-roadmap.adapter';

interface Draft {
  name: string;
  all: boolean;
  groupIds: string[];
  created?: CourseRoadmap;
  assigned?: boolean;
}

@Component({
  selector: 'app-roadmap-setup-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericCheckbox,
    GenericConfirmModal,
    GenericEmptyState,
    GenericInput,
    GenericSegmented,
    GenericSpinner,
    ErrorStateComponent,
    TPipe,
  ],
  templateUrl: './roadmap-setup-page.component.html',
  styleUrl: './roadmap-setup-page.component.css',
})
export class RoadmapSetupPageComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly service = inject(CourseRoadmapsService);
  private readonly groupService = inject(CohortGroupsService);
  private readonly i18n = inject(I18nPort);
  private readonly courseRoute = this.route.parent ?? this.route;
  readonly courseId = toSignal(this.courseRoute.paramMap, {
    initialValue: this.courseRoute.snapshot.paramMap,
  });
  readonly id = computed(() => this.courseId().get('id') ?? '');
  readonly list = this.service.listResource(this.id);
  readonly settings = this.service.settingsResource(this.id);
  readonly groups = this.groupService.listGroups(() => this.id());
  readonly mode = signal('shared');
  readonly drafts = signal<Draft[]>([{ name: '', all: true, groupIds: [] }]);
  readonly confirmOpen = signal(false);
  readonly saving = signal(false);
  readonly failure = signal(false);
  readonly failureMessage = signal('');
  readonly initialized = signal(false);
  private readonly multipleAllowedAfterSave = signal(false);
  readonly existing = computed(() => (this.list.hasValue() ? this.list.value() : []));
  readonly groupList = computed(() => (this.groups.hasValue() ? this.groups.value() : []));
  /** A failed first read is an error with a retry, never an endless spinner. */
  readonly loadFailed = computed(() => !!this.list.error() || !!this.groups.error());

  /** Retries only the reads that failed. */
  retryLoad(): void {
    if (this.list.error()) this.list.reload();
    if (this.groups.error()) this.groups.reload();
  }
  readonly uncovered = computed(() =>
    this.groupList().filter(
      group =>
        !this.existing().some(
          roadmap => roadmap.visibleToAll !== false || roadmap.groupIds?.includes(group.id),
        ) && !this.drafts().some(draft => draft.all || draft.groupIds.includes(group.id)),
    ),
  );

  constructor() {
    // New courses start with one shared roadmap; the commission mode seeds one draft per group.
    this.mode.set(this.existing().length ? 'add' : 'shared');
  }

  setMode(mode: string): void {
    this.mode.set(mode);
    if (mode === 'groups' && !this.initialized() && this.groups.hasValue()) {
      this.drafts.set(
        this.groupList().map(group => ({
          name: `Roadmap ${group.name}`,
          all: false,
          groupIds: [group.id],
        })),
      );
      this.initialized.set(true);
    } else if (mode === 'shared' && !this.existing().length) {
      this.drafts.set([{ name: '', all: true, groupIds: [] }]);
    }
  }
  update(index: number, name: string): void {
    this.drafts.update(rows => rows.map((row, i) => (i === index ? { ...row, name } : row)));
  }
  add(): void {
    this.drafts.update(rows => [...rows, { name: '', all: false, groupIds: [] }]);
  }
  toggle(index: number, id: string, checked: boolean): void {
    this.drafts.update(rows =>
      rows.map((row, i) =>
        i !== index
          ? row
          : {
              ...row,
              all: false,
              groupIds: checked
                ? [...new Set([...row.groupIds, id])]
                : row.groupIds.filter(groupId => groupId !== id),
            },
      ),
    );
  }
  toggleAll(index: number, checked: boolean): void {
    this.drafts.update(rows =>
      rows.map((row, i) => (i === index ? { ...row, all: checked, groupIds: [] } : row)),
    );
  }
  askConfirm(): void {
    this.confirmOpen.set(true);
  }
  async save(): Promise<void> {
    const courseId = this.id();
    if (this.saving() || !courseId) return;
    this.confirmOpen.set(false);
    this.saving.set(true);
    this.failure.set(false);
    this.failureMessage.set('');
    try {
      const rows = this.drafts();
      if (!this.existing().length && !rows[0]?.created)
        rows[0].created = await firstValueFrom(this.service.create(courseId, rows[0].name.trim()));
      if (
        rows.length > 1 &&
        this.settings.hasValue() &&
        !this.settings.value().multipleRoadmapsAllowed
      )
        if (!this.multipleAllowedAfterSave()) {
          await firstValueFrom(this.service.updateSettings(courseId, true));
          this.multipleAllowedAfterSave.set(true);
        }
      for (const row of rows) {
        row.created ??= await firstValueFrom(this.service.create(courseId, row.name.trim(), 'OWN'));
        if (!row.assigned && !(row.all && row.created.visibleToAll !== false)) {
          await firstValueFrom(
            this.service.assignGroups(row.created.roadmapId, row.all, row.groupIds),
          );
          row.assigned = true;
        } else if (row.all) row.assigned = true;
        this.drafts.set([...rows]);
      }
      await this.router.navigate(['/roadmap/teacher/course', courseId, 'roadmaps']);
    } catch (error: unknown) {
      this.drafts.set([...this.drafts()]);
      this.failureMessage.set(
        (error instanceof RoadmapApiError
          ? groupUncoveredMessage(error.code, error.params, this.groupList(), (key, params) =>
              this.i18n.t(key, params),
            )
          : undefined) ?? '',
      );
      this.failure.set(true);
    } finally {
      this.saving.set(false);
    }
  }
}
