import { Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { distinctUntilChanged, skip } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericEmptyState,
  GenericInput,
  GenericSelect,
  type GenericSelectOption,
} from '@2026-p4-fe/ui';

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
    RouterLink,
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericEmptyState,
    GenericInput,
    GenericSelect,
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
      <generic-button
        variant="ghost"
        size="sm"
        [routerLink]="['/courses', courseCohortId(), 'general']"
      >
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

            <generic-input
              #nameInput
              class="field field-md"
              name="nombre"
              [required]="true"
              [label]="'badges.catalog.name' | t"
              [error]="nameRejected() ? (errorKey()! | t) : ''"
              [value]="name()"
              (valueChange)="name.set($event)"
            />

            <div>
              <span class="field-label field-label-block ui-font">
                {{ 'badges.catalog.icon' | t }}
              </span>
              <div class="icon-options">
                @for (code of genericIcons; track code) {
                  <button
                    type="button"
                    genericButton
                    class="icon-option"
                    [variant]="iconSel() === code ? 'primary' : 'ghost'"
                    [attr.aria-pressed]="iconSel() === code"
                    [attr.aria-label]="code"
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

            <generic-select
              class="field field-sm"
              [label]="'badges.catalog.type' | t"
              [options]="typeOptions()"
              [value]="type()"
              (valueChange)="changeType(toBadgeType($event))"
            />

            @if (type() === 'CROSS_CUTTING') {
              <div class="field-row">
                <generic-select
                  class="field field-wide"
                  [label]="'badges.catalog.criterion' | t"
                  [placeholder]="'badges.catalog.pickCriterion' | t"
                  [options]="criterionOptions()"
                  [value]="criterion() ?? ''"
                  (valueChange)="changeCriterion(toCriterion($event))"
                />

                @if (needsValue()) {
                  <generic-input
                    class="field field-input-number tabular"
                    type="number"
                    name="valor"
                    [min]="1"
                    [label]="'badges.catalog.value' | t"
                    [value]="valueCriterion()?.toString() ?? ''"
                    (valueChange)="valueCriterion.set(toPositiveNumber($event))"
                  />
                }
              </div>
            }

            @if (showNode()) {
              <generic-select
                class="field field-md"
                [label]="'badges.catalog.node' | t"
                [placeholder]="'badges.catalog.pickNode' | t"
                [options]="nodeOptions()"
                [value]="nodeId() ?? ''"
                (valueChange)="nodeId.set($event || null)"
              />
            }

            <div class="form-actions">
              <generic-button
                variant="primary"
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
        <generic-button variant="primary" size="md" class="new-badge" (click)="showForm.set(true)">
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
      padding: var(--space-5);
    }
    .catalog-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-4);
      margin-bottom: var(--space-5);
    }
    .catalog-title-row {
      display: flex;
      align-items: baseline;
      gap: var(--space-4);
    }
    .catalog-count {
      font-size: 0.75rem;
      opacity: 0.8;
    }
    .catalog-form {
      display: block;
      margin-bottom: var(--space-5);
      padding: 1.25rem;
      border: 2px solid var(--accent-primary-fill);
      border-radius: 0.5rem;
      background: var(--bg-surface-alt);
    }
    .catalog-form-body {
      display: flex;
      flex-direction: column;
      gap: var(--space-4);
    }
    .catalog-form-title {
      font-size: 0.875rem;
    }
    .field {
      display: flex;
      flex-direction: column;
      gap: var(--space-1);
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
      margin-bottom: var(--space-2);
    }
    .field-input-number {
      width: 7rem;
    }
    .field-row {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      gap: var(--space-3);
    }
    .icon-options {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
    }
    .icon-option {
      position: relative;
    }
    .icon-option-flag {
      position: absolute;
      top: -0.5rem;
      right: -0.5rem;
    }
    .form-actions {
      display: flex;
      gap: var(--space-3);
    }
    .dim {
      opacity: 0.6;
    }
    .catalog-grid {
      display: grid;
      grid-template-columns: 1fr;
      gap: var(--space-4);
    }
    .catalog-card {
      padding: var(--space-4);
      border: 2px solid var(--border-subtle);
      border-radius: 0.5rem;
      background: var(--bg-surface-alt);
    }
    .catalog-card-body {
      display: flex;
      flex-direction: column;
      gap: var(--space-2);
    }
    .catalog-card-head {
      display: flex;
      align-items: center;
      gap: var(--space-3);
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
      gap: var(--space-2);
      margin-top: var(--space-1);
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
      margin-bottom: var(--space-5);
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
  /** Host of the Nombre field; its native input gets the focus when the name is rejected. */
  private readonly nameInput = viewChild<string, ElementRef<HTMLElement>>('nameInput', {
    read: ElementRef,
  });
  protected readonly name = signal('');
  protected readonly iconSel = signal<string | null>(null);
  protected readonly type = signal<BadgeType>('CROSS_CUTTING');
  protected readonly criterion = signal<BadgeCriterion | null>(null);
  protected readonly valueCriterion = signal<number | null>(null);
  protected readonly nodeId = signal<string | null>(null);

  protected readonly genericIcons = Object.keys(GENERIC_ICONS);
  protected readonly criteria = Object.keys(CRITERION_LABEL) as BadgeCriterion[];

  /** Options of the badge type selector, translated. */
  protected readonly typeOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return [
      { value: 'CROSS_CUTTING', label: this.i18n.t('badges.catalog.typeCross') },
      { value: 'PER_NODE', label: this.i18n.t('badges.catalog.typePerNode') },
    ];
  });

  /** Options of the criterion selector, translated. */
  protected readonly criterionOptions = computed<GenericSelectOption[]>(() =>
    this.criteria.map(c => ({ value: c, label: this.criterionLabel(c) })),
  );

  /** Nodes of every section; the section name prefixes each one because the kit select has no groups. */
  protected readonly nodeOptions = computed<GenericSelectOption[]>(() =>
    this.store
      .sections()
      .flatMap(u => u.activities.map(a => ({ value: a.id, label: `${u.name} · ${a.name}` }))),
  );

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
        if (this.nameRejected()) this.nameInput()?.nativeElement.querySelector('input')?.focus();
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

  protected toBadgeType(value: string): BadgeType {
    return value === 'PER_NODE' ? 'PER_NODE' : 'CROSS_CUTTING';
  }

  protected toCriterion(value: string): BadgeCriterion | null {
    return this.criteria.find(c => c === value) ?? null;
  }

  /** The value field only accepts positive numbers; anything else counts as empty. */
  protected toPositiveNumber(value: string): number | null {
    const n = Number(value);
    return value.trim() !== '' && Number.isFinite(n) && n > 0 ? n : null;
  }

  protected changeCriterion(c: BadgeCriterion | null): void {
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
