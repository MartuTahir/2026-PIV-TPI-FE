import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Injector,
  OnInit,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  runInInjectionContext,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpErrorResponse, HttpResourceRef } from '@angular/common/http';

import { Observable, concatMap, finalize, map, of } from 'rxjs';

import {
  GenericButton,
  GenericCallout,
  GenericConfirmModal,
  GenericDisclosure,
  GenericDrawer,
  GenericInput,
  GenericSelect,
  GenericSelectOption,
  GenericTabs,
  type GenericTabItem,
} from '@2026-p4-fe/ui';

import { valueOr } from '../../../../core/http';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import {
  ApiError,
  problemSlug,
  resolveErrorMessage,
  toProblemDetails,
} from '../../../../core/models/problem-details.model';
import { SectionResponse } from '../../data-access/section.models';
import { SectionsService } from '../../data-access/sections.service';
import { SectionRestrictionsService } from '../../data-access/section-restrictions.service';
import { CohortGroupsService } from '../../data-access/cohort-groups.service';
import { CohortGroup } from '../../data-access/cohort-groups.models';
import { SectionSettingsEditorComponent } from '../../ui/section-settings-editor/section-settings-editor.component';
import {
  RestrictionCondition,
  RestrictionOnUnmet,
  RestrictionOperator,
  SectionRestrictionConfiguration,
} from '../../data-access/course-section.models';

import {
  isEditableActivity,
  type PrerequisiteMode,
  type RuleGroup,
  type RuleNode,
  type Section,
  withSubsections,
} from '../../../roadmap/data-access/roadmap/roadmap.models';
import type { Biome } from '../../../roadmap/data-access/roadmap/biomes';
import { RoadmapStore } from '../../../roadmap/data-access/roadmap/roadmap.store';
import {
  addDraftLeaf,
  draftFromRule,
  draftLeafIds,
  draftToRule,
  dissolveDraftGroup,
  groupMarkedOperands,
  lastGroupId,
  removeDraftLeaf,
  requirementLeaf,
  requirementSummary,
  setDraftOp,
  type RequirementDraft,
  type RequirementGroupDraft,
  type RequirementRef,
} from '../../../roadmap/domain/requirement-picker';
import { isRuleGroup, needsRuleTree } from '../../../roadmap/domain/rule-tree';
import {
  optionIdsOf,
  type PrerequisiteOption,
  type PrerequisiteOptions,
  type PrerequisiteSection,
} from '../../../roadmap/domain/prerequisite-options';
import { unitRuleCandidates } from '../../../roadmap/domain/unlock-rules';
import { PrerequisitePickerComponent } from '../../../roadmap/ui/prerequisite-picker/prerequisite-picker.component';
import {
  RequirementsRulePanelComponent,
  requirementOperandRows,
  ruleOperandRowId,
  type RequirementsRuleOperand,
} from '../../../roadmap/ui/requirements-rule-panel/requirements-rule-panel.component';
import { BIOME_LABEL } from '../../../roadmap/ui/labels';

/** Tabs of the section drawer. */
type SectionTab = 'identity' | 'rules';

/** A failure the roadmap store already reported with its own toast. */
class StoreReportedError {
  constructor(readonly cause: unknown) {}
}

/**
 * Editor of a Courses section from the course content page: its settings, its map biome, the
 * group/date visibility filter and the unlock rules of the roadmap unit, in the same drawer the
 * node editor uses.
 */
@Component({
  selector: 'app-section-editor-drawer',
  imports: [
    GenericButton,
    GenericCallout,
    GenericConfirmModal,
    GenericDisclosure,
    GenericDrawer,
    GenericInput,
    GenericSelect,
    GenericTabs,
    OverlayFocusDirective,
    PrerequisitePickerComponent,
    RequirementsRulePanelComponent,
    SectionSettingsEditorComponent,
    TPipe,
  ],
  templateUrl: './section-editor-drawer.component.html',
  styleUrl: './section-editor-drawer.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  // A typed or picked value anywhere in the drawer counts as a change to confirm before closing.
  host: { '(input)': 'markEdited()', '(change)': 'markEdited()' },
})
export class SectionEditorDrawerComponent implements OnInit {
  private readonly i18n = inject(I18nPort);
  private readonly sections = inject(SectionsService);
  private readonly restrictions = inject(SectionRestrictionsService);
  private readonly groups = inject(CohortGroupsService);
  private readonly store = inject(RoadmapStore);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);

  readonly section = input.required<SectionResponse>();
  readonly closed = output<void>();
  readonly saved = output<void>();

  /** Settings revision this drawer writes with; updated after each successful save. */
  private readonly revision = linkedSignal(() => this.section().settings.revision);

  private readonly settingsEditor = viewChild<SectionSettingsEditorComponent>('sectionSettings');

  readonly activeTab = signal<SectionTab>('identity');
  readonly saving = signal(false);
  readonly saveError = signal('');
  readonly visibilityError = signal('');

  /** Roadmap unit of the Courses section, absent until the section is synced. */
  readonly unit = computed<Section | undefined>(() =>
    this.store.unitOfCourseSection(this.section().title),
  );

  readonly biome = linkedSignal<Biome>(() => this.unit()?.biome ?? 'Forest');
  readonly biomeOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return (Object.keys(BIOME_LABEL) as Biome[]).map(value => ({
      value,
      label: this.i18n.t(BIOME_LABEL[value].label),
    }));
  });

  readonly tabs = computed<GenericTabItem[]>(() => {
    this.i18n.lang();
    return [
      { id: 'identity', label: this.i18n.t('sectionDrawer.tabs.identity') },
      { id: 'rules', label: this.i18n.t('sectionDrawer.tabs.rules') },
    ];
  });

  // --- Visibility (group / date) -------------------------------------------------------------

  readonly selectedGroupId = signal('');
  readonly visibleFrom = signal('');
  readonly visibleUntil = signal('');
  private readonly otherConditions = signal<RestrictionCondition[]>([]);
  private readonly operator = signal<RestrictionOperator>('ALL');
  private readonly onUnmet = signal<RestrictionOnUnmet>('LOCKED');
  private readonly groupResource = signal<HttpResourceRef<CohortGroup[] | undefined> | null>(null);
  private readonly visibilityDirty = signal(false);
  private restrictionsLoaded = false;

  // --- Rules ---------------------------------------------------------------------------------

  readonly selecting = signal(false);
  readonly ruleMarked = signal<readonly string[]>([]);
  private readonly ruleDraft = signal<RequirementDraft | null>(null);
  private readonly ruleDirty = signal(false);

  readonly ruleOptions = computed<PrerequisiteOptions>(() => {
    const unit = this.unit();
    if (!unit) return { sections: [], elements: [] };
    const candidates = unitRuleCandidates(this.store.sections(), unit.id);
    // If the unit is the first one there is nothing before it; still let the teacher pick
    // another unit and let the backend reject a rule that would close a cycle.
    const offered = candidates.length
      ? candidates
      : this.store
          .sections()
          .filter(section => section.id !== unit.id)
          .map(section => ({
            id: section.id,
            name: section.name,
            blocked: false,
            misplaced: false,
          }));
    const all = withSubsections(this.store.sections());
    const byId = new Map(all.map(section => [section.id, section]));
    const elements: PrerequisiteOption[] = [];
    const blocked = new Map(offered.map(candidate => [candidate.id, candidate.blocked]));

    const build = (section: Section, path: string, isTopLevel: boolean): PrerequisiteSection => {
      const element: PrerequisiteOption = {
        id: section.id,
        kind: 'section',
        name: section.name,
        path,
        blocked: isTopLevel ? (blocked.get(section.id) ?? false) : false,
      };
      elements.push(element);
      const nodes: PrerequisiteOption[] = section.activities
        // A section rule can only require nodes that block on their own. A node whose flag is
        // absent counts as mandatory, like the rest of the editor.
        .filter(activity => isEditableActivity(activity) && activity.isMandatory !== false)
        .map(activity => ({
          id: activity.id,
          kind: 'node',
          name: activity.name,
          path: '',
          blocked: false,
        }));
      elements.push(...nodes);
      const childSections = [...(section.subsections ?? [])]
        .sort((a, b) => a.order - b.order)
        .map(child => build(child, section.name, false));
      return { element, nodes, sections: childSections };
    };

    const tree = offered.flatMap(candidate => {
      const section = byId.get(candidate.id);
      return section ? [build(section, '', true)] : [];
    });
    return { sections: tree, elements };
  });

  private readonly ruleNames = computed(
    () => new Map(this.ruleOptions().elements.map(element => [element.id, element.name])),
  );

  private readonly knownIds = computed(() => optionIdsOf(this.ruleOptions()));

  private readonly savedRuleDraft = computed<RequirementDraft>(() => {
    const unit = this.unit();
    if (!unit) return { op: 'AND', minXpText: '', operands: [] };
    if (unit.rule) return draftFromRule(unit.rule, this.knownIds()).draft;
    return {
      op: unit.prerequisiteMode ?? 'AND',
      minXpText: '',
      operands: (unit.prerequisiteSectionIds ?? []).map(id => requirementLeaf(id)),
    };
  });

  private readonly currentRuleDraft = computed(() => this.ruleDraft() ?? this.savedRuleDraft());

  readonly ruleLeafIds = computed(() => draftLeafIds(this.currentRuleDraft()));
  readonly ruleMode = computed(() => this.currentRuleDraft().op);
  readonly ruleRows = computed<RequirementsRuleOperand[]>(() => {
    this.i18n.lang();
    return requirementOperandRows(
      this.currentRuleDraft(),
      id => this.ruleNames().get(id) ?? id,
      n => this.i18n.t('requirementsPicker.groupLabel', { n }),
      () => 'unit',
    );
  });
  readonly ruleSummary = computed(() => {
    this.i18n.lang();
    return requirementSummary(this.currentRuleDraft(), id => this.ruleNames().get(id) ?? id, {
      and: this.i18n.t('rulesWizard.group.and'),
      or: this.i18n.t('rulesWizard.group.or'),
      xp: minXp => this.i18n.t('requirementsPicker.xpValue', { xp: minXp }),
    });
  });

  ngOnInit(): void {
    this.groupResource.set(
      runInInjectionContext(this.injector, () =>
        this.groups.listGroups(() => this.section().courseCohortId, { quiet: true }),
      ),
    );
    this.loadVisibility();
  }

  private loadVisibility(): void {
    this.restrictions
      .getRestrictions(this.section().id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: configuration => {
          this.restrictionsLoaded = true;
          const conditions = configuration.conditions ?? [];
          const group = conditions.find(condition => condition.type === 'GROUP');
          const date = conditions.find(condition => condition.type === 'DATE');
          this.otherConditions.set(
            conditions.filter(condition => condition !== group && condition !== date),
          );
          this.operator.set(configuration.operator);
          this.onUnmet.set(configuration.onUnmet);
          this.selectedGroupId.set(group?.cohortGroupId ?? '');
          this.visibleFrom.set(this.toLocalValue(date?.from));
          this.visibleUntil.set(this.toLocalValue(date?.until));
        },
        error: () => this.visibilityError.set(this.i18n.t('sectionDrawer.visibility.loadError')),
      });
  }

  setSelectedGroupId(value: string): void {
    this.selectedGroupId.set(value);
    this.visibilityDirty.set(true);
    this.visibilityError.set('');
  }

  setVisibleFrom(value: string): void {
    this.visibleFrom.set(value);
    this.visibilityDirty.set(true);
    this.visibilityError.set('');
  }

  setVisibleUntil(value: string): void {
    this.visibleUntil.set(value);
    this.visibilityDirty.set(true);
    this.visibilityError.set('');
  }

  setBiome(value: string): void {
    if (value in BIOME_LABEL) this.biome.set(value as Biome);
  }

  /** `datetime-local` shows local time without a zone; the API receives the local offset. */
  toLocalValue(value?: string): string {
    return value ? value.slice(0, 16) : '';
  }

  private toOffsetDateTime(localValue: string): string {
    const localDate = new Date(localValue);
    const offsetMinutes = -localDate.getTimezoneOffset();
    const sign = offsetMinutes >= 0 ? '+' : '-';
    const absoluteMinutes = Math.abs(offsetMinutes);
    const hours = Math.floor(absoluteMinutes / 60)
      .toString()
      .padStart(2, '0');
    const minutes = (absoluteMinutes % 60).toString().padStart(2, '0');
    return `${localValue}:00${sign}${hours}:${minutes}`;
  }

  close(): void {
    this.cancelRuleSelection();
    this.closed.emit();
  }

  /** Set once the person types or picks something in the drawer. */
  private readonly edited = signal(false);
  /** The "discard what you entered?" confirmation is open. */
  readonly discardConfirmOpen = signal(false);
  private readonly hasEdits = computed(
    () => this.edited() || this.visibilityDirty() || this.ruleDirty(),
  );

  markEdited(): void {
    this.edited.set(true);
  }

  /**
   * X, Escape, the backdrop or Cancel. Never while saving (closing would cut the save chain
   * half way); with changes, asks first.
   */
  requestClose(): void {
    if (this.saving()) return;
    if (this.hasEdits()) {
      this.discardConfirmOpen.set(true);
      return;
    }
    this.close();
  }

  confirmDiscard(): void {
    this.discardConfirmOpen.set(false);
    this.close();
  }

  // --- Rule editing (same behaviour as the node editor) --------------------------------------

  toggleRuleSelection(): void {
    if (this.selecting()) {
      this.selecting.set(false);
      this.ruleMarked.set([]);
      return;
    }
    this.startRulePicking();
    this.selecting.set(true);
  }

  toggleRuleLeaf(id: string): void {
    this.startRulePicking();
    const draft = this.currentRuleDraft();
    const wasRequired = draftLeafIds(draft).includes(id);
    this.writeRuleDraft(wasRequired ? removeDraftLeaf(draft, id) : addDraftLeaf(draft, id));
  }

  markRuleOperand(rowId: string): void {
    const marked = this.ruleMarked();
    this.ruleMarked.set(
      marked.includes(rowId) ? marked.filter(id => id !== rowId) : [...marked, rowId],
    );
  }

  groupRuleOperands(op: PrerequisiteMode): void {
    this.startRulePicking();
    const refs = this.markedRuleRefs();
    if (refs.length === 0) return;
    const draft = this.currentRuleDraft();
    const groupId = lastGroupId(draft) + 1;
    this.writeRuleDraft(groupMarkedOperands(draft, refs, op, groupId));
    this.ruleMarked.set([]);
  }

  removeRuleOperand(rowId: string): void {
    this.startRulePicking();
    const draft = this.currentRuleDraft();
    const group = draft.operands.find(
      (operand): operand is RequirementGroupDraft =>
        operand.kind === 'group' && ruleOperandRowId(operand) === rowId,
    );
    this.writeRuleDraft(
      group ? dissolveDraftGroup(draft, group.id) : removeDraftLeaf(draft, rowId),
    );
    this.ruleMarked.set(this.ruleMarked().filter(id => id !== rowId));
  }

  setRuleMode(op: PrerequisiteMode): void {
    this.startRulePicking();
    this.writeRuleDraft(setDraftOp(this.currentRuleDraft(), 0, op));
  }

  cancelRuleSelection(): void {
    this.ruleDraft.set(null);
    this.ruleDirty.set(false);
    this.selecting.set(false);
    this.ruleMarked.set([]);
  }

  private startRulePicking(): void {
    if (this.ruleDraft() === null) this.ruleDraft.set(this.savedRuleDraft());
    if (!this.selecting()) {
      this.selecting.set(true);
      this.ruleMarked.set([]);
    }
  }

  private writeRuleDraft(draft: RequirementDraft): void {
    this.ruleDraft.set(draft);
    this.ruleDirty.set(true);
    const rows = new Set(draft.operands.map(ruleOperandRowId));
    this.ruleMarked.set(this.ruleMarked().filter(id => rows.has(id)));
  }

  private markedRuleRefs(): RequirementRef[] {
    const draft = this.currentRuleDraft();
    const marked = this.ruleMarked();
    return draft.operands.flatMap<RequirementRef>(operand => {
      if (!marked.includes(ruleOperandRowId(operand))) return [];
      return operand.kind === 'leaf'
        ? [{ kind: 'leaf', itemId: operand.itemId }]
        : [{ kind: 'group', groupId: operand.id }];
    });
  }

  private ruleTree(): RuleGroup | undefined {
    const positions = new Map(
      this.ruleOptions().elements.map((element, index) => [element.id, index]),
    );
    const tree = draftToRule(
      this.currentRuleDraft(),
      id => positions.get(id) ?? Number.MAX_SAFE_INTEGER,
    );
    const typed = this.withElementTypes(tree);
    const hasNode = this.ruleLeafIds().some(
      id => this.ruleOptions().elements.find(element => element.id === id)?.kind === 'node',
    );
    return needsRuleTree(typed) || hasNode ? typed : undefined;
  }

  /** Explicit types are required when a section rule names a node. */
  private withElementTypes(rule: RuleGroup): RuleGroup {
    const kinds = new Map(this.ruleOptions().elements.map(element => [element.id, element.kind]));
    const walk = (node: RuleNode): RuleNode =>
      isRuleGroup(node)
        ? { ...node, operands: node.operands.map(walk) }
        : {
            ...node,
            elementType: kinds.get(node.elementId) === 'section' ? 'SECTION' : 'NODE',
          };
    return walk(rule) as RuleGroup;
  }

  private ruleModeOfSave(): PrerequisiteMode {
    return this.ruleRows().length >= 2 ? this.ruleMode() : 'AND';
  }

  readonly groupSelectOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    const resource = this.groupResource();
    const groups = (resource ? valueOr(resource, undefined) : undefined) ?? [];
    return [
      { value: '', label: this.i18n.t('sectionDrawer.visibility.anyGroup') },
      ...groups.map(group => ({ value: group.id, label: group.name })),
    ];
  });

  /** Error of the group field when the cohort groups could not be loaded. */
  readonly groupLoadError = computed(() =>
    this.groupResource()?.error() ? this.i18n.t('courses.sectionSettings.groupsLoadError') : '',
  );

  // --- Save ----------------------------------------------------------------------------------

  save(): void {
    const value = this.settingsEditor()?.collect();
    if (!value) return;
    if (
      this.visibleFrom() &&
      this.visibleUntil() &&
      Date.parse(this.visibleFrom()) >= Date.parse(this.visibleUntil())
    ) {
      this.saveError.set(this.i18n.t('courses.restrictionEditor.errors.dateOrder'));
      return;
    }
    if (this.visibilityDirty() && !this.restrictionsLoaded) {
      this.saveError.set(this.i18n.t('sectionDrawer.visibility.loadError'));
      return;
    }
    this.saving.set(true);
    this.saveError.set('');
    const current = this.section();
    const coreChanged =
      value.title !== current.title ||
      value.description !== (current.description ?? '') ||
      value.isVisible !== current.isVisible;

    const section$ = coreChanged
      ? this.sections.updateSection(current.id, {
          title: value.title,
          description: value.description,
          isVisible: value.isVisible,
        })
      : of(current);

    section$
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        concatMap(() =>
          this.sections.replaceSectionSettings(current.id, this.revision(), value.settings).pipe(
            map(settings => {
              this.revision.set(settings.revision);
              return settings;
            }),
          ),
        ),
        concatMap(() => this.saveBiome()),
        concatMap(() => this.saveRules()),
        concatMap(() => this.saveVisibility()),
        finalize(() => this.saving.set(false)),
      )
      .subscribe({
        next: () => {
          this.visibilityDirty.set(false);
          this.sections.invalidateListingCache();
          this.saved.emit();
          this.closed.emit();
        },
        // The roadmap store already toasts a failed rules save: the drawer only stays open.
        error: (error: unknown) => {
          if (!(error instanceof StoreReportedError)) this.saveError.set(this.errorText(error));
        },
      });
  }

  private saveBiome(): Observable<void> {
    const unit = this.unit();
    if (!unit) return of(void 0);
    const biome = this.biome();
    if (biome === (unit.biome ?? 'Forest')) return of(void 0);
    this.store.editSection(unit.id, {
      name: unit.name,
      xpThreshold: unit.xpThreshold,
      biome,
    });
    return of(void 0);
  }

  private saveRules(): Observable<void> {
    const unit = this.unit();
    if (!unit || !this.ruleDirty()) return of(void 0);
    return new Observable<void>(subscriber => {
      this.store.saveUnitRules(
        unit.id,
        {
          mode: this.ruleModeOfSave(),
          prerequisiteIds: this.ruleLeafIds().filter(
            id =>
              this.ruleOptions().elements.find(element => element.id === id)?.kind === 'section',
          ),
          rule: this.ruleTree(),
        },
        () => {
          this.ruleDirty.set(false);
          subscriber.next();
          subscriber.complete();
        },
        error => subscriber.error(new StoreReportedError(error)),
      );
    });
  }

  private saveVisibility(): Observable<void> {
    if (!this.restrictionsLoaded || !this.visibilityDirty()) return of(void 0);
    const conditions = [...this.otherConditions()];
    const group = this.selectedGroupId();
    const from = this.visibleFrom();
    const until = this.visibleUntil();
    if (group) conditions.push({ type: 'GROUP', cohortGroupId: group });
    if (from || until) {
      conditions.push({
        type: 'DATE',
        from: from ? this.toOffsetDateTime(from) : undefined,
        until: until ? this.toOffsetDateTime(until) : undefined,
      });
    }
    const configuration: SectionRestrictionConfiguration = {
      operator: this.operator(),
      onUnmet: this.onUnmet(),
      conditions,
    };
    return this.restrictions
      .replaceRestrictions(this.section().id, configuration)
      .pipe(map(() => void 0));
  }

  private errorText(error: unknown): string {
    if (error instanceof ApiError) {
      return (
        resolveErrorMessage(this.i18n, error.problem, error.slug) ??
        this.i18n.t('courses.sectionSettings.errors.generic')
      );
    }
    if (error instanceof HttpErrorResponse) {
      const problem = toProblemDetails(error.error);
      if (problem) {
        return (
          resolveErrorMessage(this.i18n, problem, problemSlug(problem)) ??
          this.i18n.t('courses.sectionSettings.errors.generic')
        );
      }
      if (error.status === 409) {
        return this.i18n.t('courses.sectionSettings.errors.conflict');
      }
    }
    return this.i18n.t('courses.sectionSettings.errors.generic');
  }
}
