import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';

import {
  GenericCard,
  GenericPageHeader,
  GenericSegmented,
  GenericSegmentedOption,
  GenericSkeleton,
  GenericText,
} from '@2026-p4-fe/ui';

import { valueOr } from '../../../../core/http';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { BreadcrumbService } from '../../../../core/layout/breadcrumb/breadcrumb.service';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { ToastService } from '../../../../core/services/toast.service';
import { cohortDisplayName } from '../../../courses/data-access/cohort-settings.models';
import { CoursesService } from '../../../courses/data-access/courses.service';
import { casinoErrorText, isVersionConflict } from '../../data-access/casino-errors';
import { enumKey } from '../../data-access/casino-room-display';
import {
  CASINO_DIFFICULTIES,
  CASINO_GAMES,
  RoomFormValue,
  roomFormFrom,
  toRoomWrite,
} from '../../data-access/casino-room-form';
import { CasinoGame, CasinoTemplateDifficulty } from '../../data-access/casino.models';
import { CasinoService } from '../../data-access/casino.service';
import { CasinoLoadErrorComponent } from '../../ui/casino-load-error/casino-load-error.component';
import { CasinoRoomFormComponent } from '../../ui/casino-room-form/casino-room-form.component';

/**
 * Creates a room (`:courseId/rooms/new`) from a game and one of its templates, or edits a saved
 * one (`:courseId/rooms/:roomId/edit`). Staff only: the same capability that picks the teacher
 * view of the rooms list. A new room is saved as a draft; publishing is an action of its detail.
 */
@Component({
  selector: 'app-casino-room-form-page',
  imports: [
    CasinoLoadErrorComponent,
    CasinoRoomFormComponent,
    GenericCard,
    GenericPageHeader,
    GenericSegmented,
    GenericSkeleton,
    GenericText,
    TPipe,
  ],
  template: `
    <section class="casino-page">
      <generic-page-header
        [title]="(editing() ? 'casino.form.editTitle' : 'casino.form.createTitle') | t"
        [subtitle]="(editing() ? 'casino.form.editSubtitle' : 'casino.form.createSubtitle') | t"
      />

      @if (!staff()) {
        <app-casino-load-error
          as="forbidden"
          [backLink]="backLink()"
          [backLabel]="'casino.detail.back' | t"
        />
      } @else {
        @if (!editing()) {
          <generic-card>
            <div class="panel">
              <generic-segmented
                [label]="'casino.form.game' | t"
                [options]="gameOptions()"
                [(value)]="game"
              />
              <generic-segmented
                [label]="'casino.form.template' | t"
                [options]="templateOptions()"
                [(value)]="template"
              />
              <generic-text [muted]="true">{{ 'casino.form.templateHint' | t }}</generic-text>
            </div>
          </generic-card>
        }

        @if (initial(); as value) {
          <app-casino-room-form
            [initial]="value"
            [editing]="editing()"
            [saving]="saving()"
            [error]="error()"
            [conflict]="conflict()"
            (submitted)="save($event)"
            (cancelled)="leave()"
            (reload)="takeLastVersion()"
          />
        } @else if (loadError(); as failure) {
          <app-casino-load-error
            [error]="failure"
            [backLink]="backLink()"
            [backLabel]="'casino.detail.back' | t"
            (retry)="retry()"
          />
        } @else {
          <div class="grid" role="status" [attr.aria-label]="'casino.form.loading' | t">
            @for (placeholder of [0, 1, 2]; track placeholder) {
              <generic-skeleton variant="card" aria-hidden="true" />
            }
          </div>
        }
      }
    </section>
  `,
  styleUrl: '../casino-pages.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CasinoRoomFormPageComponent {
  private readonly i18n = inject(I18nPort);
  private readonly casino = inject(CasinoService);
  private readonly permissions = inject(PermissionsService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  /** Route params; `roomId` only on the edit route. */
  readonly courseId = input.required<string>();
  readonly roomId = input<string>();

  protected readonly staff = computed(() => this.permissions.can('manageCourseCatalog'));
  protected readonly editing = computed(() => !!this.roomId());

  /** Create only: what the form starts from. */
  protected readonly game = signal<string>('ROULETTE');
  protected readonly template = signal<string>('EASY');

  private readonly roomResource = this.casino.room(
    () => (this.staff() && this.editing() ? this.courseId() : undefined),
    () => this.roomId(),
    () => true,
  );
  private readonly templatesResource = this.casino.templates(
    () => (this.staff() && !this.editing() ? this.courseId() : undefined),
    () => this.game() as CasinoGame,
  );

  private readonly room = computed(() => valueOr(this.roomResource, undefined));
  /**
   * The edit form starts from the room as it was first read and is not filled again: taking the
   * last version after a conflict only refreshes `version`, so what was typed stays.
   */
  private readonly savedForm = linkedSignal<RoomFormValue | undefined, RoomFormValue | undefined>({
    source: () => {
      const room = this.room();
      return room && roomFormFrom(room);
    },
    computation: (next, previous) => previous?.value ?? next,
  });

  protected readonly initial = computed((): RoomFormValue | undefined => {
    if (this.editing()) return this.savedForm();
    const picked = valueOr(this.templatesResource, undefined)?.find(
      item => item.template === this.template(),
    );
    return picked && roomFormFrom(picked);
  });
  protected readonly loadError = computed(() =>
    this.editing() ? this.roomResource.error() : this.templatesResource.error(),
  );

  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly conflict = signal(false);

  protected readonly backLink = computed(() => {
    const rooms = `/game-rooms/${encodeURIComponent(this.courseId())}`;
    const room = this.roomId();
    return room ? `${rooms}/rooms/${encodeURIComponent(room)}` : rooms;
  });
  private readonly cohorts = inject(CoursesService).getMyActiveCohortsResource(() => true);

  constructor() {
    inject(BreadcrumbService).bindPageCrumbs(() => {
      const cohort = this.cohorts.value()?.content.find(item => item.id === this.courseId());
      const actionLabel = this.editing()
        ? this.i18n.t('casino.form.editTitle')
        : this.i18n.t('casino.form.createTitle');
      return [
        ...(cohort
          ? [
              {
                label: cohortDisplayName(cohort),
                path: `/game-rooms/${encodeURIComponent(this.courseId())}`,
              },
            ]
          : []),
        { label: actionLabel },
      ];
    });
  }

  protected readonly gameOptions = computed(() => this.options('game', CASINO_GAMES));
  protected readonly templateOptions = computed(() =>
    this.options('form.difficulty', CASINO_DIFFICULTIES),
  );

  protected retry(): void {
    this.roomResource.reload();
    this.templatesResource.reload();
  }

  protected leave(): void {
    void this.router.navigateByUrl(this.backLink());
  }

  /** After a version conflict: reads the room again for its `version`, keeping the typed values. */
  protected takeLastVersion(): void {
    this.error.set('');
    this.conflict.set(false);
    this.roomResource.reload();
  }

  protected save(value: RoomFormValue): void {
    if (this.saving()) return;
    const course = this.courseId();
    const room = this.room();
    const body = toRoomWrite(value);
    this.saving.set(true);
    this.error.set('');
    this.conflict.set(false);
    const request = room
      ? this.casino.updateRoom(course, room.roomId, { ...body, version: room.version ?? 0 })
      : this.casino.createRoom(course, {
          ...body,
          game: value.game as CasinoGame,
          template: value.template as CasinoTemplateDifficulty,
        });
    request.subscribe({
      next: saved => {
        this.saving.set(false);
        this.toast.success(this.i18n.t(room ? 'casino.actions.saved' : 'casino.actions.created'));
        void this.router.navigateByUrl(
          `/game-rooms/${encodeURIComponent(course)}/rooms/${saved.roomId}`,
        );
      },
      error: (failure: unknown) => {
        this.saving.set(false);
        this.error.set(casinoErrorText(this.i18n, failure));
        this.conflict.set(isVersionConflict(failure));
      },
    });
  }

  private options(group: string, values: readonly string[]): GenericSegmentedOption[] {
    this.i18n.lang();
    return values.map(value => ({
      value,
      label: this.i18n.t(`casino.${group}.${enumKey(value)}`),
    }));
  }
}
