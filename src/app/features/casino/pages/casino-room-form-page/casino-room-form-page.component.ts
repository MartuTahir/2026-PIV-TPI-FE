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

import { GenericSkeleton } from '@2026-p4-fe/ui';

import { valueOr } from '../../../../core/http';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { ToastService } from '../../../../core/services/toast.service';
import { bindCasinoCourseCrumb } from '../../data-access/casino-course-crumb';
import { OfferEditorHeadComponent } from '../../../marketplace/ui/offer-editor-head/offer-editor-head.component';
import {
  casinoErrorText,
  isVersionConflict,
  roomFieldErrors,
} from '../../data-access/casino-errors';
import {
  RoomFieldKey,
  RoomFormValue,
  roomFormFrom,
  toRoomCreate,
  toRoomWrite,
} from '../../data-access/casino-room-form';
import { CasinoGame, CasinoRoomTemplate } from '../../data-access/casino.models';
import { CasinoService, isBankNotConfigured } from '../../data-access/casino.service';
import { CASINO_HELP_TOPICS } from '../../help-topics';
import { CasinoLoadErrorComponent } from '../../ui/casino-load-error/casino-load-error.component';
import {
  CasinoBankState,
  CasinoRoomFormComponent,
} from '../../ui/casino-room-form/casino-room-form.component';

/**
 * Creates a room (`:courseId/rooms/new`) from a game and one of its templates, or edits a saved
 * one (`:courseId/rooms/:roomId/edit`), in the steps of the room editor. Staff only: the same
 * capability that picks the teacher view of the rooms list. A new room is saved as a draft;
 * publishing is an action of its detail, which checks the bank this page only warns about.
 */
@Component({
  selector: 'app-casino-room-form-page',
  imports: [
    CasinoLoadErrorComponent,
    CasinoRoomFormComponent,
    GenericSkeleton,
    OfferEditorHeadComponent,
    TPipe,
  ],
  template: `
    <section class="casino-page">
      <app-offer-editor-head
        [title]="(editing() ? 'casino.form.editTitle' : 'casino.form.createTitle') | t"
        [subtitle]="(editing() ? 'casino.form.editSubtitle' : 'casino.form.createSubtitle') | t"
        [helpTopic]="helpTopics.roomEditor"
        [backLink]="backLink()"
        [backLabel]="'casino.detail.back' | t"
      />

      @if (!staff()) {
        <app-casino-load-error
          as="forbidden"
          [backLink]="backUrl()"
          [backLabel]="'casino.detail.back' | t"
        />
      } @else if (initial(); as value) {
        <app-casino-room-form
          [initial]="value"
          [templates]="templates()"
          [pickedGame]="editing() ? '' : game()"
          [pickedTemplate]="editing() ? '' : template()"
          [editing]="editing()"
          [saving]="saving()"
          [error]="error()"
          [conflict]="conflict()"
          [serverFields]="serverFields()"
          [bank]="bank()"
          (gamePick)="game.set($event)"
          (templatePick)="template.set($event)"
          (submitted)="save($event)"
          (cancelled)="leave()"
          (reload)="takeLastVersion()"
        />
      } @else if (loadError(); as failure) {
        <app-casino-load-error
          [error]="failure"
          [backLink]="backUrl()"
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

  protected readonly helpTopics = CASINO_HELP_TOPICS;
  protected readonly staff = computed(() => this.permissions.can('manageCourseCatalog'));
  protected readonly editing = computed(() => !!this.roomId());

  /** Create only: what the form starts from. */
  protected readonly game = signal<CasinoGame>('ROULETTE');
  protected readonly template = signal<string>('EASY');

  private readonly roomResource = this.casino.room(
    () => (this.staff() && this.editing() ? this.courseId() : undefined),
    () => this.roomId(),
    () => true,
  );
  private readonly templatesResource = this.casino.templates(
    () => (this.staff() && !this.editing() ? this.courseId() : undefined),
    () => this.game(),
  );
  private readonly bankResource = this.casino.bank(() =>
    this.staff() ? this.courseId() : undefined,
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

  /**
   * The templates of the picked game. While the ones of another game load, the last ones stay, so
   * the editor stays on screen (and on its step) instead of going back to a skeleton.
   */
  protected readonly templates = linkedSignal<
    readonly CasinoRoomTemplate[] | undefined,
    readonly CasinoRoomTemplate[]
  >({
    source: () => valueOr(this.templatesResource, undefined),
    computation: (next, previous) => next ?? previous?.value ?? [],
  });

  protected readonly initial = computed((): RoomFormValue | undefined => {
    if (this.editing()) return this.savedForm();
    const picked = this.templates().find(item => item.template === this.template());
    return picked && roomFormFrom(picked);
  });
  protected readonly loadError = computed(() =>
    this.editing() ? this.roomResource.error() : this.templatesResource.error(),
  );

  /** The bank of the course, for the note of the coins step; a failure never blocks the editor. */
  protected readonly bank = computed((): CasinoBankState => {
    const error = this.bankResource.error();
    if (error) return { kind: isBankNotConfigured(error) ? 'missing' : 'unknown' };
    const bank = valueOr(this.bankResource, undefined);
    return bank ? { kind: 'ready', budget: bank.bankBudget } : { kind: 'loading' };
  });

  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly conflict = signal(false);
  protected readonly serverFields = signal<readonly RoomFieldKey[]>([]);

  protected readonly backUrl = computed(() => {
    const rooms = `/game-rooms/${encodeURIComponent(this.courseId())}`;
    const room = this.roomId();
    return room ? `${rooms}/rooms/${encodeURIComponent(room)}` : rooms;
  });
  protected readonly backLink = computed(() => [this.backUrl()]);

  constructor() {
    bindCasinoCourseCrumb(this.courseId, () => ({
      label: this.editing()
        ? this.i18n.t('casino.form.editTitle')
        : this.i18n.t('casino.form.createTitle'),
    }));
  }

  protected retry(): void {
    this.roomResource.reload();
    this.templatesResource.reload();
  }

  protected leave(): void {
    void this.router.navigateByUrl(this.backUrl());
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
    this.saving.set(true);
    this.error.set('');
    this.conflict.set(false);
    this.serverFields.set([]);
    const request = room
      ? this.casino.updateRoom(course, room.roomId, {
          ...toRoomWrite(value),
          version: room.version ?? 0,
        })
      : this.casino.createRoom(course, toRoomCreate(value));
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
        this.serverFields.set(roomFieldErrors(failure));
      },
    });
  }
}
