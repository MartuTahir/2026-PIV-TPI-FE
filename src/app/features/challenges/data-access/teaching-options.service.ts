import { HttpResourceRef } from '@angular/common/http';
import {
  Injectable,
  Injector,
  computed,
  effect,
  inject,
  runInInjectionContext,
  signal,
  untracked,
} from '@angular/core';

import { HttpGenericService, skipErrorToast } from '../../../core/http';
import { I18nPort } from '../../../core/i18n';
import { ToastService } from '../../../core/services/toast.service';
import { PermissionsService } from '../../../core/services/permissions.service';
import { TokenStoreService } from '../../../core/services/token-store.service';

import { CourseCohortDetail } from '../../courses/data-access/cohort-detail.models';
import { CourseCohortPageResponse } from '../../courses/data-access/course-cohort.models';
import { toTeachingOptions } from './teaching-options.models';

/**
 * Session-scoped declarative queries shared by creation and template authoring. Every screen that
 * reads them shows its own failure, so none of the reads raises the global toast.
 */
@Injectable({ providedIn: 'root' })
export class TeachingOptionsService {
  private readonly http = inject(HttpGenericService);
  private readonly injector = inject(Injector);
  private readonly session = inject(TokenStoreService);
  private readonly permissions = inject(PermissionsService);
  private readonly toast = inject(ToastService, { optional: true });
  private readonly i18n = inject(I18nPort, { optional: true });
  private partialWarned = false;
  private readonly requested = signal(false);
  readonly enabled = computed(() => this.permissions.can('listOwnCohorts'));
  private readonly owner = computed(() =>
    this.enabled() && this.requested() ? this.session.userId() : null,
  );
  private readonly pages = signal<HttpResourceRef<CourseCohortPageResponse | undefined>[]>([]);
  private readonly details = signal<HttpResourceRef<CourseCohortDetail | undefined>[]>([]);
  private readonly first = this.http.resource<CourseCohortPageResponse>(() =>
    this.owner()
      ? { url: '/course/course-cohorts/me?page=0&size=100', context: skipErrorToast() }
      : undefined,
  );
  private readonly detailIds = new Set<string>();
  private loadedOwner: string | null = null;

  /**
   * Why the cohorts could not be listed: the first page failed, or no cohort could be read at all.
   * When only some cohorts fail the rest stay listed and {@link partial} tells it instead.
   */
  readonly error = computed(() => {
    if (this.first.error()) return this.first.error();
    const failed = [...this.pages(), ...this.details()].find(ref => ref.error());
    if (!failed || this.loading() || this.details().some(detail => detail.hasValue())) {
      return undefined;
    }
    return failed.error();
  });
  /** Some cohorts could not be read, but the others are listed. */
  readonly partial = computed(
    () =>
      !this.error() && [...this.pages(), ...this.details()].some(ref => ref.error() !== undefined),
  );
  readonly loading = computed(
    () =>
      !!this.owner() &&
      (this.first.isLoading() ||
        this.pages().some(page => page.isLoading()) ||
        this.details().some(detail => detail.isLoading())),
  );
  readonly options = computed(() => {
    if (!this.owner() || this.error() || this.loading() || !this.first.hasValue())
      return toTeachingOptions([]);
    const assignments = [this.first, ...this.pages()].flatMap(page =>
      page.hasValue() && !page.error() ? page.value().content : [],
    );
    return toTeachingOptions(
      this.details().flatMap(detail => {
        if (!detail.hasValue() || detail.error()) return [];
        const value = detail.value();
        const assignment = assignments.find(item => item.id === value.id);
        return assignment && assignment.status !== 'ARCHIVED'
          ? [
              {
                ...value,
                courseBaseName: assignment.courseBaseName,
                professorRole: assignment.professorRole,
              },
            ]
          : [];
      }),
      this.i18n?.locale(),
    );
  });

  constructor() {
    effect(() => {
      const owner = this.owner();
      // A total failure is shown by the screen; only a partial one warns, once.
      if (!owner || this.loading() || !this.partial()) return;
      if (!this.partialWarned) {
        this.partialWarned = true;
        const msg =
          this.i18n?.t('errors.teachingOptionsPartial') ??
          'No se pudieron cargar todas tus comisiones. Es posible que la lista esté incompleta.';
        this.toast?.warning(msg);
      }
    });
    effect(() => {
      const owner = this.owner();
      if (owner !== this.loadedOwner) {
        untracked(() => {
          for (const ref of [...this.pages(), ...this.details()]) ref.destroy();
          this.pages.set([]);
          this.details.set([]);
          this.detailIds.clear();
          this.loadedOwner = owner;
          this.partialWarned = false;
        });
      }
      if (!owner || this.first.isLoading() || this.first.error() || !this.first.hasValue()) return;
      const first = this.first.value();
      untracked(() => {
        if (!this.pages().length && first.totalPages > 1) {
          this.pages.set(
            Array.from({ length: first.totalPages - 1 }, (_, index) =>
              runInInjectionContext(this.injector, () =>
                this.http.resource<CourseCohortPageResponse>(() =>
                  this.owner() === owner
                    ? {
                        url: `/course/course-cohorts/me?page=${index + 1}&size=100`,
                        context: skipErrorToast(),
                      }
                    : undefined,
                ),
              ),
            ),
          );
        }
      });
    });
    effect(() => {
      if (!this.owner() || this.first.isLoading() || this.first.error() || !this.first.hasValue())
        return;
      const pages = [this.first, ...this.pages()];
      if (pages.some(page => page.isLoading())) return;
      // A failed page only loses its own cohorts; the others still get their details.
      const items = pages
        .flatMap(page => (page.hasValue() ? page.value().content : []))
        .filter(
          item =>
            item.status !== 'ARCHIVED' && ['PROFESSOR', 'GESTOR'].includes(item.professorRole),
        );
      untracked(() => {
        const additions = items
          .filter(item => !this.detailIds.has(item.id))
          .map(item => {
            this.detailIds.add(item.id);
            const owner = this.owner();
            return runInInjectionContext(this.injector, () =>
              this.http.resource<CourseCohortDetail>(() =>
                this.owner() === owner
                  ? {
                      url: `/course/course-cohorts/${encodeURIComponent(item.id)}`,
                      context: skipErrorToast(),
                    }
                  : undefined,
              ),
            );
          });
        if (additions.length) this.details.update(details => [...details, ...additions]);
      });
    });
  }

  load(): void {
    this.requested.set(true);
  }
  reload(): void {
    for (const ref of [...this.pages(), ...this.details()]) ref.destroy();
    this.pages.set([]);
    this.details.set([]);
    this.detailIds.clear();
    this.partialWarned = false;
    this.first.reload();
  }
}
