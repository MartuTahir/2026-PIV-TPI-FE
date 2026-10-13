import { Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { distinctUntilChanged, skip } from 'rxjs';

import { GenericBadge, GenericButton, GenericCallout, GenericEmptyState } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';

import { BadgesDataPort } from '../../data-access/badges/badges-data.port';
import { BadgesApiError } from '../../data-access/badges-http/http-badges.adapter';
import {
  CRITERION_LABEL,
  CRITERION_SPECIFIC_NODE,
  CRITERIA_WITH_VALUE,
  BadgeCriterion,
  BadgeCatalog,
  NewBadge,
  BadgeType,
} from '../../data-access/badges/badges.models';
import { RoadmapStore } from '../../data-access/roadmap/roadmap.store';
import { RoadmapRoleService } from '../../data-access/session/roadmap-role.service';
import { BADGE_ICONS } from '../../ui/badge-icons/badge-icons';
import type { BadgeIcon } from '../../ui/badge-icons/badge-icons';
import { GENERIC_ICONS } from '../../ui/badge-icons/generic-icons';
import type { GenericIcon } from '../../ui/badge-icons/generic-icons';
import { PixelIconComponent } from '../../ui/pixel-icon/pixel-icon.component';

const DUPLICATE_NAME_KEY = 'badges.catalog.errors.duplicateName';

/** Maps a create failure to the i18n key of its message; anything unexpected gets the generic one. */
function createErrorKey(err: unknown): string {
  if (err instanceof BadgesApiError) {
    if (err.status === 409 || err.code === 'badge.duplicate-name') return DUPLICATE_NAME_KEY;
    if (err.status === 403 || err.code === 'course.not-owner') {
      return 'badges.catalog.errors.forbidden';
    }
    if (err.status === 400) return 'badges.catalog.errors.invalid';
  }
  return 'badges.catalog.errors.generic';
}

/**
 * Badge catalog (PROFESOR — the student sees the ones earned from their row in the
 * ranking or their inventory, not this full catalog). Creating ("＋ Nueva insignia") is PROFESOR only
 * (roadmap-requerimientos.md §9).
 */
@Component({
  selector: 'app-badges-catalog-page',
  imports: [
    PixelIconComponent,
    FormsModule,
    RouterLink,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    TPipe,
  ],
  template: `
    <div class="catalog-bar">
      <div class="catalog-title-row">
        <h2 class="rm-bar-title title-font">{{ 'badges.catalog.bar' | t }}</h2>
        @if (!loadError() && !loading()) {
          <span class="catalog-count ui-font">
            {{ 'badges.catalog.total' | t: { n: badges().length } }}
          </span>
        }
      </div>
      <generic-button variant="ghost" size="sm" routerLink="/roadmap/teacher">
        {{ 'badges.catalog.back' | t }}
      </generic-button>
    </div>

    @if (roles.role() === 'TEACHER') {
      @if (showForm()) {
        <form class="catalog-form" (submit)="create($event)">
          <div class="catalog-form-body">
            <h3 class="catalog-form-title ui-font">{{ 'badges.catalog.newTitle' | t }}</h3>

            @if (errorKey(); as key) {
              <generic-callout
                id="badge-form-error"
                tone="danger"
                [title]="'badges.catalog.errors.title' | t"
              >
                <p>{{ key | t }}</p>
              </generic-callout>
            }

            <label class="field field-md">
              <span class="field-label ui-font">{{ 'badges.catalog.name' | t }}</span>
              <input
                #nameInput
                class="field-input"
                name="nombre"
                required
                [attr.aria-invalid]="nameRejected() || null"
                [attr.aria-describedby]="nameRejected() ? 'badge-form-error' : null"
                [ngModel]="name()"
                (ngModelChange)="name.set($event)"
              />
            </label>

            <div>
              <span class="field-label field-label-block ui-font">
                {{ 'badges.catalog.icon' | t }}
              </span>
              <div class="icon-options">
                @for (code of genericIcons; track code) {
                  <button
                    type="button"
                    class="icon-option"
                    [class.icon-option-on]="iconSel() === code"
                    [attr.aria-pressed]="iconSel() === code"
                    [attr.title]="code"
                    (click)="iconSel.set(code)"
                  >
                    <app-pixel-icon
                      [grid]="genericIcon(code).grid"
                      [colors]="genericIcon(code).colors"
                      [size]="32"
                    />
                    @if (genericIcon(code).needsRework) {
                      <generic-badge class="icon-option-flag" tone="gold" size="sm">
                        {{ 'badges.catalog.iconPending' | t }}
                      </generic-badge>
                    }
                  </button>
                }
              </div>
            </div>

            <label class="field field-sm">
              <span class="field-label ui-font">{{ 'badges.catalog.type' | t }}</span>
              <select
                class="field-input"
                name="tipo"
                [ngModel]="type()"
                (ngModelChange)="changeType($event)"
              >
                <option value="CROSS_CUTTING">{{ 'badges.catalog.typeCross' | t }}</option>
                <option value="PER_NODE">{{ 'badges.catalog.typePerNode' | t }}</option>
              </select>
            </label>

            @if (type() === 'CROSS_CUTTING') {
              <div class="field-row">
                <label class="field field-wide">
                  <span class="field-label ui-font">{{ 'badges.catalog.criterion' | t }}</span>
                  <select
                    class="field-input"
                    name="criterio"
                    [ngModel]="criterion()"
                    (ngModelChange)="changeCriterion($event)"
                  >
                    <option [ngValue]="null" disabled>
                      {{ 'badges.catalog.pickCriterion' | t }}
                    </option>
                    @for (c of criteria; track c) {
                      <option [value]="c">{{ criterionLabel(c) }}</option>
                    }
                  </select>
                </label>

                @if (needsValue()) {
                  <label class="field">
                    <span class="field-label ui-font">{{ 'badges.catalog.value' | t }}</span>
                    <input
                      class="field-input field-input-number tabular"
                      type="number"
                      min="1"
                      name="valor"
                      [ngModel]="valueCriterion()"
                      (ngModelChange)="valueCriterion.set($event)"
                    />
                  </label>
                }
              </div>
            }

            @if (showNode()) {
              <label class="field field-md">
                <span class="field-label ui-font">{{ 'badges.catalog.node' | t }}</span>
                <select
                  class="field-input"
                  name="nodo"
                  [ngModel]="nodeId()"
                  (ngModelChange)="nodeId.set($event)"
                >
                  <option [ngValue]="null" disabled>{{ 'badges.catalog.pickNode' | t }}</option>
                  @for (u of store.sections(); track u.id) {
                    <optgroup [label]="u.name">
                      @for (a of u.activities; track a.id) {
                        <option [value]="a.id">{{ a.name }}</option>
                      }
                    </optgroup>
                  }
                </select>
              </label>
            }

            <div class="form-actions">
              <generic-button
                variant="cyan"
                size="sm"
                type="submit"
                [disabled]="!formValid() || saving()"
              >
                {{ (saving() ? 'badges.catalog.creating' : 'badges.catalog.create') | t }}
              </generic-button>
              <generic-button variant="ghost" size="sm" type="button" (click)="cancelForm()">
                {{ 'badges.catalog.cancel' | t }}
              </generic-button>
            </div>
          </div>
        </form>
      } @else {
        <generic-button variant="cyan" size="md" class="new-badge" (click)="showForm.set(true)">
          {{ 'badges.catalog.new' | t }}
        </generic-button>
      }
    }

    @if (loading()) {
      <p class="dim">{{ 'badges.catalog.loading' | t }}</p>
    } @else if (loadError()) {
      <generic-empty-state
        [title]="'badges.catalog.loadErrorTitle' | t"
        [description]="'badges.catalog.loadErrorDescription' | t"
      >
        <generic-button action variant="secondary" size="sm" (click)="retry()">
          {{ 'badges.catalog.retry' | t }}
        </generic-button>
      </generic-empty-state>
    } @else if (badges().length === 0) {
      <generic-empty-state
        [title]="'badges.catalog.emptyTitle' | t"
        [description]="'badges.catalog.emptyDescription' | t"
      />
    } @else {
      <div class="catalog-grid">
        @for (i of badges(); track i.badgeId) {
          <div class="catalog-card">
            <div class="catalog-card-body">
              <div class="catalog-card-head">
                <app-pixel-icon [grid]="icon(i).grid" [colors]="icon(i).colors" [size]="56" />
                <h3 class="catalog-card-name title-font">{{ i.name }}</h3>
              </div>
              <p class="catalog-card-desc">{{ i.description }}</p>
              <div class="catalog-tags">
                <generic-badge tone="neutral" appearance="outline" size="sm">
                  {{ typeLabel(i) }}
                </generic-badge>
                <generic-badge tone="neutral" appearance="outline" size="sm">
                  {{ 'badges.catalog.origin.' + i.origin | t }}
                </generic-badge>
                @if (i.pendingIcon) {
                  <generic-badge tone="gold" size="sm">
                    {{ 'badges.catalog.pendingIcon' | t }}
                  </generic-badge>
                }
              </div>
            </div>
          </div>
        }
      </div>
    }
  `,
  styles: `
    :host {
      display: block;
      padding: 1.5rem;
    }
    .catalog-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      margin-bottom: 1.5rem;
    }
    .catalog-title-row {
      display: flex;
      align-items: baseline;
      gap: 1rem;
    }
    .catalog-count {
      font-size: 0.75rem;
      opacity: 0.8;
    }
    .catalog-form {
      display: block;
      margin-bottom: 1.5rem;
      padding: 1.25rem;
      border: 2px solid var(--accent-primary-fill);
      border-radius: 0.5rem;
      background: var(--bg-surface-alt);
    }
    .catalog-form-body {
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }
    .catalog-form-title {
      font-size: 0.875rem;
    }
    .field {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
    }
    .field-md {
      max-width: 24rem;
    }
    .field-sm {
      max-width: 20rem;
    }
    .field-wide {
      min-width: 16rem;
    }
    .field-label {
      font-size: 0.75rem;
    }
    .field-label-block {
      display: block;
      margin-bottom: 0.5rem;
    }
    .field-input {
      padding: 0.375rem 0.625rem;
      border-radius: 0.25rem;
      font-size: 0.875rem;
    }
    .field-input-number {
      width: 7rem;
    }
    .field-row {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      gap: 0.75rem;
    }
    .icon-options {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }
    .icon-option {
      position: relative;
      padding: 0.5rem;
      border: 2px solid var(--border-subtle);
      border-radius: 0.25rem;
      background: var(--bg-surface);
      cursor: pointer;
    }
    .icon-option-on {
      border-color: var(--accent-primary-fill);
    }
    .icon-option-flag {
      position: absolute;
      top: -0.5rem;
      right: -0.5rem;
    }
    .form-actions {
      display: flex;
      gap: 0.75rem;
    }
    .dim {
      opacity: 0.6;
    }
    .catalog-grid {
      display: grid;
      grid-template-columns: 1fr;
      gap: 1rem;
    }
    .catalog-card {
      padding: 1rem;
      border: 2px solid var(--border-subtle);
      border-radius: 0.5rem;
      background: var(--bg-surface-alt);
    }
    .catalog-card-body {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
    }
    .catalog-card-head {
      display: flex;
      align-items: center;
      gap: 0.75rem;
    }
    .catalog-card-name {
      font-size: 0.75rem;
      line-height: 1.6;
    }
    .catalog-card-desc {
      font-size: 0.875rem;
      opacity: 0.8;
    }
    .catalog-tags {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
      margin-top: 0.25rem;
    }
    @media (min-width: 640px) {
      .catalog-grid {
        grid-template-columns: repeat(2, 1fr);
      }
    }
    @media (min-width: 1024px) {
      .catalog-grid {
        grid-template-columns: repeat(3, 1fr);
      }
    }
    .new-badge {
      display: flex;
      width: 100%;
      margin-bottom: 1.5rem;
    }
    .new-badge ::ng-deep .btn {
      flex: 1;
      border-style: dashed;
    }
  `,
})
export class BadgesCatalogPageComponent {
  private readonly i18n = inject(I18nPort);
  protected readonly roles = inject(RoadmapRoleService);
  protected readonly store = inject(RoadmapStore);
  private readonly data = inject(BadgesDataPort);
  private readonly route = inject(ActivatedRoute);

  private readonly paramMap = this.route.paramMap
    ? toSignal(this.route.paramMap, {
        initialValue: this.route.snapshot?.paramMap,
      })
    : signal(this.route.snapshot?.paramMap ?? null);

  protected readonly courseCohortId = computed(() => {
    return this.paramMap()?.get('id') ?? '';
  });

  private readonly _badges = signal<BadgeCatalog[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadError = signal(false);
  protected readonly badges = this._badges.asReadonly();

  constructor() {
    this.load();
    if (this.route.paramMap) {
      toObservable(this.courseCohortId)
        .pipe(skip(1), distinctUntilChanged())
        .subscribe(() => this.load());
    }
  }

  load(): void {
    const id = this.courseCohortId();
    if (!id) {
      this._badges.set([]);
      this.loading.set(false);
      this.loadError.set(true);
      return;
    }
    this.loadError.set(false);
    this.loading.set(true);
    this.store.open(id);
    this.data.getCatalog(id).subscribe({
      next: list => {
        this._badges.set(list);
        this.loading.set(false);
        this.loadError.set(false);
      },
      error: () => {
        this._badges.set([]);
        this.loading.set(false);
        this.loadError.set(true);
      },
    });
  }

  protected retry(): void {
    this.load();
  }

  // ── creation ("＋ New badge") ──────────────────────────────
  protected readonly showForm = signal(false);
  protected readonly saving = signal(false);
  /** i18n key of the last create error, shown in the form's danger callout. */
  protected readonly errorKey = signal<string | null>(null);
  /** The backend rejected the name (409): the Nombre field is marked invalid and linked to the error. */
  protected readonly nameRejected = computed(() => this.errorKey() === DUPLICATE_NAME_KEY);
  private readonly nameInput = viewChild<ElementRef<HTMLInputElement>>('nameInput');
  protected readonly name = signal('');
  protected readonly iconSel = signal<string | null>(null);
  protected readonly type = signal<BadgeType>('CROSS_CUTTING');
  protected readonly criterion = signal<BadgeCriterion | null>(null);
  protected readonly valueCriterion = signal<number | null>(null);
  protected readonly nodeId = signal<string | null>(null);

  protected readonly genericIcons = Object.keys(GENERIC_ICONS);
  protected readonly criteria = Object.keys(CRITERION_LABEL) as BadgeCriterion[];

  protected readonly needsValue = computed(() => {
    const c = this.criterion();
    return c !== null && CRITERIA_WITH_VALUE.has(c);
  });
  private readonly needsNodeByCriterion = computed(
    () => this.criterion() === CRITERION_SPECIFIC_NODE,
  );
  /** PER_NODE always asks for a node; CROSS_CUTTING only if the chosen criterion is "specific node". */
  protected readonly showNode = computed(
    () => this.type() === 'PER_NODE' || this.needsNodeByCriterion(),
  );

  protected readonly formValid = computed(() => {
    if (!this.name().trim() || !this.iconSel()) return false;
    if (this.type() === 'CROSS_CUTTING') {
      if (!this.criterion()) return false;
      if (this.needsValue() && !(this.valueCriterion() && this.valueCriterion()! > 0)) return false;
      if (this.needsNodeByCriterion() && !this.nodeId()) return false;
      return true;
    }
    return !!this.nodeId();
  });

  protected create(e: Event): void {
    e.preventDefault();
    if (!this.formValid()) return;

    const dto: NewBadge = {
      name: this.name().trim(),
      icon: this.iconSel()!,
      type: this.type(),
      criterion: this.type() === 'CROSS_CUTTING' ? this.criterion()! : undefined,
      valueCriterion: this.needsValue() ? this.valueCriterion()! : undefined,
      nodeId: this.showNode() ? this.nodeId()! : undefined,
    };

    this.saving.set(true);
    this.errorKey.set(null);
    this.data.create(this.courseCohortId(), dto).subscribe({
      next: () => {
        this.saving.set(false);
        this.cancelForm();
        this.load();
      },
      error: (err: unknown) => {
        this.saving.set(false);
        this.errorKey.set(createErrorKey(err));
        // Move focus to the field the error is about, so keyboard users can fix it right away.
        if (this.nameRejected()) this.nameInput()?.nativeElement.focus();
      },
    });
  }

  protected changeType(t: BadgeType): void {
    this.type.set(t);
    this.criterion.set(null);
    this.valueCriterion.set(null);
    this.nodeId.set(null);
    this.errorKey.set(null);
  }

  protected changeCriterion(c: BadgeCriterion): void {
    this.criterion.set(c);
    this.valueCriterion.set(null);
    this.nodeId.set(null);
    this.errorKey.set(null);
  }

  protected cancelForm(): void {
    this.showForm.set(false);
    this.errorKey.set(null);
    this.name.set('');
    this.iconSel.set(null);
    this.type.set('CROSS_CUTTING');
    this.criterion.set(null);
    this.valueCriterion.set(null);
    this.nodeId.set(null);
  }

  protected genericIcon(code: string): GenericIcon {
    return GENERIC_ICONS[code];
  }

  protected criterionLabel(c: BadgeCriterion): string {
    this.i18n.lang();
    return this.i18n.t(`badges.criteria.${c}`);
  }

  protected icon(i: BadgeCatalog): BadgeIcon | GenericIcon {
    const code = i.code;
    const lower = code?.toLowerCase();
    return (
      BADGE_ICONS[code] ??
      (lower ? BADGE_ICONS[lower] : undefined) ??
      GENERIC_ICONS[code] ??
      (lower ? GENERIC_ICONS[lower] : undefined) ??
      GENERIC_ICONS['generic_star']
    );
  }

  protected typeLabel(i: BadgeCatalog): string {
    this.i18n.lang();
    return this.i18n.t(
      i.type === 'PER_NODE' ? 'badges.catalog.typePerNodeLabel' : 'badges.catalog.typeCrossLabel',
    );
  }
}
