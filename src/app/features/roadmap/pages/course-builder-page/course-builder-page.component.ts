import { HttpContext } from '@angular/common/http';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericEmptyState,
} from '@2026-p4-fe/ui';

import type { Biome } from '../../data-access/roadmap/biomes';
import { ChallengePoolStore } from '../../data-access/challenge-pool/challenge-pool.store';
import type {
  Activity,
  IconKey,
  LivesPolicy,
  NodeType,
} from '../../data-access/roadmap/roadmap.models';
import { XP_BY_DIFFICULTY } from '../../data-access/roadmap/roadmap.models';
import { RoadmapStore } from '../../data-access/roadmap/roadmap.store';
import { ChallengesService } from '../../../challenges/data-access/challenges.service';
import { SKIP_ERROR_TOAST } from '../../../../core/interceptors/auth.interceptor';
import type { Biome as EditorBiome } from '../../domain/world-gen/world-types';
import {
  editedNodeFromEditor,
  newNodeFromEditor,
} from '../../ui/entity-editor-dialog/editor-mappers';
import {
  EntityEditorDialogComponent,
  type EditorResult,
} from '../../ui/entity-editor-dialog/entity-editor-dialog.component';
import { BIOME_LABEL, DIFFICULTY_LABEL, NODE_TYPE_LABEL } from '../../ui/labels';
import {
  NodeCreationWizardComponent,
  type NodeWizardResult,
} from '../../ui/node-creation-wizard/node-creation-wizard.component';
import { RoleSwitchComponent } from '../../ui/role-switch/role-switch.component';
import {
  RulesWizardComponent,
  type RulesWizardResult,
} from '../../ui/rules-wizard/rules-wizard.component';

interface Editing {
  isNew: boolean;
  sectionId: string;
  nodeId?: string;
  heading: string;
  title: string;
  description: string;
  biome: EditorBiome;
  nodeType: NodeType;
  url: string;
  challengeId?: string;
  isMandatory?: boolean;
  livesPolicy?: LivesPolicy;
  available?: boolean;
  iconKey?: IconKey;
  contentId?: string;
}

const SECTION_COLOR = '#6366f1';

/** Page size of the fallback catalogue read; the Motor caps `size` at 100. */
const CATALOG_PAGE_SIZE = 100;

const NODE_ICON: Record<NodeType, string> = {
  theory: '📄',
  'theoretical-challenge': '✏️',
  'practical-challenge': '🧪',
  boss: '👹',
  milestone: '🏁',
};

/**
 * Teacher list editor (phase 2 of the move to nodes): sections and their nodes, straight on the
 * `RoadmapStore` — the same model as the teacher map and the backend. The course comes from the
 * route (`:id` = courseCohortId). Sections are read-only here (HU-37, T-37.1): they are managed in
 * Courses, so this page links there instead of creating, renaming, moving or removing them. Nodes
 * are created and edited with the same dialog and rules as the map.
 */
@Component({
  selector: 'app-course-builder-page',
  standalone: true,
  imports: [
    RouterLink,
    EntityEditorDialogComponent,
    NodeCreationWizardComponent,
    RulesWizardComponent,
    RoleSwitchComponent,
    GenericBadge,
    GenericCallout,
    GenericCard,
    GenericButton,
    GenericEmptyState,
  ],
  template: `
    <div class="rm-page">
      <!-- Top navigation bar -->
      <div class="rm-bar">
        <generic-button variant="ghost" size="sm" routerLink="/roadmap/teacher">
          ← Asignaturas
        </generic-button>
        <div class="rm-bar-actions">
          <generic-button
            variant="green"
            size="sm"
            [routerLink]="['/roadmap/teacher/map', store.courseCohortId()]"
          >
            🗺️ Generar Mapa
          </generic-button>
          <app-role-switch />
        </div>
      </div>

      <!-- Course header -->
      <div class="builder-head">
        <h1 class="builder-title title-font">🧩 {{ store.roadmap()?.name || 'Curso nuevo' }}</h1>
        <generic-badge tone="cyan">🌍 {{ counts().sections }} unidades</generic-badge>
        <generic-badge tone="cyan">🎯 {{ counts().nodes }} nodos</generic-badge>
        <generic-badge tone="cyan">🔗 {{ counts().prerequisites }} prerrequisitos</generic-badge>
      </div>

      <div class="sections-bar">
        <p class="sections-hint">
          Las unidades se gestionan en Cursos: desde acá solo se editan sus nodos.
        </p>
        <generic-button
          variant="secondary"
          size="sm"
          [disabled]="syncing()"
          (click)="store.syncSections()"
        >
          {{ syncing() ? 'Sincronizando…' : 'Sincronizar con Materias' }}
        </generic-button>
      </div>

      @let sync = store.sectionSync();
      @if (sync.status === 'error') {
        <generic-callout class="sync-error" tone="danger" title="No se sincronizaron las unidades">
          <p>{{ sync.message }}</p>
          @if (sync.retryable) {
            <generic-button action variant="ghost" size="sm" (click)="store.syncSections()">
              Reintentar
            </generic-button>
          }
        </generic-callout>
      }

      @let retired = store.retiredUnits();
      @if (retired.length > 0) {
        <generic-callout
          class="retired-units"
          tone="warning"
          title="Unidades dadas de baja en Materias"
        >
          <p>
            Ya no se ven en el recorrido, junto con sus nodos. Los alumnos conservan el progreso que
            tenían en ellas, y si la unidad se reactiva en Materias vuelve con sus nodos.
          </p>
          <ul class="retired-list">
            @for (unit of retired; track unit.id) {
              <li>
                {{ unit.name }} —
                {{ unit.nodeCount === 1 ? '1 nodo' : unit.nodeCount + ' nodos' }}
              </li>
            }
          </ul>
          <generic-button action variant="ghost" size="sm" (click)="store.dismissRetiredUnits()">
            Entendido
          </generic-button>
        </generic-callout>
      }

      <!-- Section list (read-only: sections belong to Courses) -->
      <div class="rm-list">
        @for (un of store.sections(); track un.id) {
          <generic-card>
            <div class="section-row">
              <span class="section-dot" [style.background]="sectionColor"></span>
              <strong class="section-name">{{ $index + 1 }}. {{ un.name }}</strong>

              <!-- 3D Biome badge -->
              <generic-badge tone="gold" appearance="outline" size="sm">
                {{ biomeInfo(un.biome).icon }} {{ biomeInfo(un.biome).label }}
              </generic-badge>

              <span class="spacer"></span>

              <!-- Links to the cohort's section list until the section carries its Courses id. -->
              <a
                class="section-link"
                [routerLink]="coursesSectionsLink()"
                [attr.aria-label]="'Ver la unidad ' + un.name + ' en Cursos'"
              >
                ↗ Ver en Cursos
              </a>
            </div>

            <!-- Section nodes -->
            <div class="node-list">
              @for (no of un.activities; track no.id) {
                <div class="node-row">
                  <span class="node-icon" aria-hidden="true">{{ nodeIcon[no.type] }}</span>
                  <span class="node-name">{{ no.name }}</span>
                  <generic-badge tone="cyan" appearance="outline" size="sm">
                    {{ nodeTypeLabel[no.type] }}
                  </generic-badge>
                  @if (no.available === false) {
                    <generic-badge tone="red" appearance="outline" size="sm">
                      No disponible
                    </generic-badge>
                  } @else {
                    <generic-badge tone="green" appearance="outline" size="sm">
                      Disponible
                    </generic-badge>
                  }
                  @if (no.type === 'theory') {
                    <generic-badge tone="neutral" appearance="outline" size="sm">
                      {{ no.isMandatory ? 'Obligatoria' : 'Opcional' }}
                    </generic-badge>
                    <generic-badge tone="neutral" appearance="outline" size="sm">
                      Material: {{ materialLabel(un.id, no.contentId) }}
                    </generic-badge>
                  }
                  @if (no.difficulty) {
                    <generic-badge tone="gold" appearance="outline" size="sm">
                      {{ difficultyLabel[no.difficulty] }} · {{ xpByDifficulty[no.difficulty] }} XP
                    </generic-badge>
                  }
                  @let pCount = prerequisiteCountFor(no.id);
                  @if (pCount > 0) {
                    <generic-badge tone="neutral" appearance="outline" size="sm">
                      🔗 {{ pCount }} {{ pCount === 1 ? 'prerrequisito' : 'prerrequisitos' }} ({{
                        no.prerequisiteMode ?? 'AND'
                      }})
                    </generic-badge>
                  }
                  @if (no.resourceUrl) {
                    <a [href]="no.resourceUrl" target="_blank" rel="noopener" class="node-link">
                      ↗ enlace
                    </a>
                  }
                  <span class="spacer"></span>
                  <button
                    (click)="store.moveActivity(un.id, no.id, 'up')"
                    aria-label="Subir nodo"
                    class="icon-btn"
                    [disabled]="$index === 0"
                  >
                    ↑
                  </button>
                  <button
                    (click)="store.moveActivity(un.id, no.id, 'down')"
                    aria-label="Bajar nodo"
                    class="icon-btn"
                    [disabled]="$last"
                  >
                    ↓
                  </button>
                  <generic-button variant="ghost" size="sm" (click)="editNode(un.id, no)">
                    Editar
                  </generic-button>
                  <generic-button variant="cyan" size="sm" (click)="openRules(no.id)">
                    🔗 Reglas
                  </generic-button>
                  <generic-button
                    variant="magenta"
                    size="sm"
                    (click)="store.removeActivity(un.id, no.id)"
                  >
                    ✕
                  </generic-button>
                </div>
              } @empty {
                <p class="node-empty">Todavía no hay nodos en esta unidad.</p>
              }
              <generic-button variant="ghost" size="sm" (click)="newNode(un.id)">
                + Nodo
              </generic-button>
              <generic-button variant="cyan" size="sm" (click)="openWizard(un.id)">
                🧩 Asistente
              </generic-button>
            </div>
          </generic-card>
        } @empty {
          @if (store.roadmapMissing()) {
            <generic-empty-state
              title="Este curso todavía no tiene roadmap"
              description="Crealo desde la plantilla estándar (lectura, práctica y desafío integrador por unidad). Las unidades se gestionan en Cursos."
            >
              <generic-button action variant="gold" (click)="store.initFromTemplate()">
                Crear desde plantilla
              </generic-button>
            </generic-empty-state>
          } @else {
            <generic-empty-state
              title="Sin unidades"
              description="Este curso todavía no tiene unidades. Se crean y ordenan desde Cursos."
            />
          }
        }
      </div>

      @if (editing(); as e) {
        <app-entity-editor-dialog
          kind="node"
          [heading]="e.heading"
          [initialTitle]="e.title"
          [initialDescription]="e.description"
          [initialBiome]="e.biome"
          [initialNodeType]="e.nodeType"
          [initialUrl]="e.url"
          [initialChallengeId]="e.challengeId ?? ''"
          [initialIsMandatory]="e.isMandatory ?? true"
          [initialLivesPolicy]="e.livesPolicy ?? 'STANDARD'"
          [initialAvailable]="e.available ?? true"
          [initialIconKey]="e.iconKey"
          [initialContentId]="e.contentId"
          [materials]="store.materialChoicesOf(e.sectionId)"
          [challengePool]="challengePoolCatalog()"
          [isNew]="e.isNew"
          [retriesFromMotor]="retriesFromMotor()"
          (cancelled)="cancelEditing()"
          (retryMaterials)="store.loadMaterials()"
          (retryChallengePool)="challengePoolStore.load(store.courseCohortId())"
          (saveResult)="onSave($event)"
        />
      }

      @if (wizardSectionId(); as sectionId) {
        <app-node-creation-wizard
          [sections]="store.sections()"
          [initialSectionId]="sectionId"
          [challengePool]="challengePoolCatalog()"
          (cancelled)="closeWizard()"
          (retryChallengePool)="challengePoolStore.load(store.courseCohortId())"
          (completed)="onWizardSave($event)"
        />
      }

      @if (rulesNodeId(); as nodeId) {
        <app-rules-wizard
          [sections]="store.sections()"
          [connections]="store.connections()"
          [initialNodeId]="nodeId"
          (cancelled)="closeRules()"
          (completed)="onRulesSave($event)"
        />
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .builder-head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.75rem;
      margin-top: 1rem;
    }
    .builder-title {
      font-size: 1.5rem;
      font-weight: 700;
      color: var(--accent-primary);
    }
    .sections-bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
      margin-top: 1.25rem;
    }
    .sections-hint {
      margin: 0;
      font-size: 0.875rem;
      opacity: 0.7;
    }
    .sync-error,
    .retired-units {
      display: block;
      margin-top: 0.75rem;
    }
    .retired-list {
      margin: 0.5rem 0 0;
      padding-left: 1.25rem;
    }
    .section-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.75rem;
    }
    .section-dot {
      flex-shrink: 0;
      width: 1rem;
      height: 1rem;
      border-radius: 50%;
      box-shadow: 0 1px 3px rgb(0 0 0 / 0.3);
    }
    .section-name {
      font-size: 1rem;
    }
    .spacer {
      flex: 1;
    }
    .section-link {
      font-size: 0.75rem;
      color: var(--accent-primary);
    }
    .icon-btn {
      padding: 0.125rem 0.5rem;
      border: 0;
      border-radius: 0.25rem;
      background: transparent;
      color: inherit;
      font: inherit;
      cursor: pointer;
    }
    .icon-btn:hover:not(:disabled) {
      background: var(--bg-surface-alt);
    }
    .icon-btn:disabled {
      opacity: 0.3;
      cursor: default;
    }
    .node-list {
      display: grid;
      gap: 0.375rem;
      margin-top: 0.75rem;
      margin-left: 0.5rem;
      justify-items: start;
    }
    .node-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem;
      width: 100%;
      padding: 0.375rem 0.5rem;
      border-radius: 0.25rem;
      background: var(--bg-surface-alt);
      font-size: 0.75rem;
    }
    .node-icon {
      flex-shrink: 0;
      font-size: 0.875rem;
    }
    .node-name {
      overflow: hidden;
      font-weight: 500;
      white-space: nowrap;
      text-overflow: ellipsis;
    }
    .node-link {
      max-width: 10rem;
      overflow: hidden;
      font-size: 10px;
      color: var(--accent-primary);
      white-space: nowrap;
      text-overflow: ellipsis;
    }
    .node-empty {
      margin: 0;
      font-size: 0.75rem;
      opacity: 0.7;
    }
    @media (min-width: 640px) {
      .node-list {
        margin-left: 1.25rem;
      }
    }
  `,
})
export class CourseBuilderPageComponent {
  protected readonly nodeIcon = NODE_ICON;
  protected readonly nodeTypeLabel = NODE_TYPE_LABEL;
  protected readonly difficultyLabel = DIFFICULTY_LABEL;
  protected readonly xpByDifficulty = XP_BY_DIFFICULTY;
  protected readonly sectionColor = SECTION_COLOR;
  readonly store = inject(RoadmapStore);
  private readonly challenges = inject(ChallengesService);
  /** Motor challenge pool (HU-47) read for the node dialog and the assistant. */
  readonly challengePoolStore = inject(ChallengePoolStore);
  readonly editing = signal<Editing | null>(null);
  readonly wizardSectionId = signal<string | null>(null);
  readonly rulesNodeId = signal<string | null>(null);
  /** Retries reported by the Motor for the node being edited (P-23): read-only, never saved. */
  readonly retriesFromMotor = signal<number | null>(null);

  /** True while the units are being synced with Courses (T-37.2): the button waits for it. */
  readonly syncing = computed(() => this.store.sectionSync().status === 'syncing');

  readonly counts = computed(() => {
    const sections = this.store.sections();
    return {
      sections: sections.length,
      nodes: sections.reduce((n, s) => n + s.activities.length, 0),
      prerequisites: this.store.connections().length,
    };
  });

  /** Units as Courses pairs them (id and name): the materials are read again when they change. */
  private readonly unitsKey = computed(() =>
    this.store
      .sections()
      .map(section => `${section.id}:${section.name}`)
      .join('|'),
  );

  /** Both challenge modalities the node dialog and the assistant can offer (HU-47). */
  readonly challengePoolCatalog = computed(() =>
    this.challengePoolStore.catalog(this.store.courseCohortId()),
  );

  constructor() {
    const id = inject(ActivatedRoute).snapshot.paramMap.get('id') ?? '';
    this.store.open(id);
    // The Courses files each unit can link (HU-04, T-04.3) depend only on the units, not on
    // their nodes: editing a node does not read them again. The Motor challenge pool (HU-47) is
    // read once per course alongside them.
    effect(() => {
      if (this.unitsKey())
        untracked(() => {
          this.store.loadMaterials();
          this.challengePoolStore.load(this.store.courseCohortId());
        });
    });
  }

  /** Title Courses gives to the material of a reading node, or why there is none to show. */
  materialLabel(sectionId: string, contentId: string | undefined): string {
    if (!contentId) return 'Sin material';
    const title = this.store.materialTitle(sectionId, contentId);
    if (title) return title;
    return this.store.materialChoicesOf(sectionId).status === 'loading'
      ? 'cargando…'
      : 'no disponible en Materias';
  }

  biomeInfo(biome?: Biome): { icon: string; label: string } {
    return BIOME_LABEL[biome ?? 'Forest'];
  }

  prerequisiteCountFor(nodeId: string): number {
    return this.store.connections().filter(c => c.nodeDestinationId === nodeId).length;
  }

  /** Section list of this cohort in Courses, where sections are created, renamed and ordered. */
  coursesSectionsLink(): string[] {
    return ['/courses', this.store.courseCohortId(), 'sections'];
  }

  newNode(sectionId: string): void {
    this.retriesFromMotor.set(null);
    this.editing.set({
      isNew: true,
      sectionId,
      heading: 'Nuevo nodo',
      title: '',
      description: '',
      biome: 'meadow',
      nodeType: 'theory',
      url: '',
    });
  }

  editNode(sectionId: string, node: Activity): void {
    this.editing.set({
      isNew: false,
      sectionId,
      nodeId: node.id,
      heading: 'Editar nodo',
      title: node.name,
      description: node.description ?? '',
      biome: 'meadow',
      nodeType: node.type,
      url: node.resourceUrl ?? '',
      challengeId: node.challengeId,
      isMandatory: node.isMandatory,
      livesPolicy: node.livesPolicy,
      available: node.available,
      iconKey: node.iconKey,
      contentId: node.contentId,
    });
    this.loadRetriesFromMotor(node.challengeId);
  }

  /** Reads the retries from the Motor (P-23, owner of the data): shown read-only in the panel. */
  private loadRetriesFromMotor(challengeId: string | undefined): void {
    this.retriesFromMotor.set(null);
    if (!challengeId) return;
    // Retries live in the academic version, and only its author (or an admin) can read
    // the history. A professor editing someone else's node falls back to the catalogue,
    // so that refusal is not worth a toast.
    this.challenges
      .getChallengeVersions(challengeId, {
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      })
      .subscribe({
        next: versions => this.retriesFromMotor.set(versions[0]?.retries ?? null),
        error: () => this.loadRetriesFromCatalog(challengeId),
      });
  }

  /** Retries of a foreign challenge, read from the published catalogue instead of its history. */
  private loadRetriesFromCatalog(challengeId: string): void {
    this.challenges.getOwnChallenges({ status: 'PUBLISHED', size: CATALOG_PAGE_SIZE }).subscribe({
      next: page =>
        this.retriesFromMotor.set(
          page.content.find(item => item.id === challengeId)?.retries ?? null,
        ),
      error: () => this.retriesFromMotor.set(null),
    });
  }

  /** Closes the editor discarding the Motor retries preview. */
  cancelEditing(): void {
    this.editing.set(null);
    this.retriesFromMotor.set(null);
  }

  /** Opens the node assistant with the unit preselected. */
  openWizard(sectionId: string): void {
    this.wizardSectionId.set(sectionId);
  }

  /** Closes the assistant without saving. */
  closeWizard(): void {
    this.wizardSectionId.set(null);
  }

  /** Saves the assistant node; only closes once the store confirms. */
  onWizardSave(result: NodeWizardResult): void {
    this.store.addActivity(result.sectionId, result.node, () => this.closeWizard());
  }

  /** Opens the rules assistant with the node preselected. */
  openRules(nodeId: string): void {
    this.rulesNodeId.set(nodeId);
  }

  /** Closes the rules assistant without saving. */
  closeRules(): void {
    this.rulesNodeId.set(null);
  }

  /** Saves the rules; on error the assistant stays open with the choice. */
  onRulesSave(result: RulesWizardResult): void {
    this.store.updateRules(result.nodeId, result.mode, result.prerequisiteNodeIds, () =>
      this.closeRules(),
    );
  }

  /** Saves the dialog; it only closes once the store confirms, so an error keeps what was typed. */
  onSave(r: EditorResult): void {
    const e = this.editing();
    if (!e) return;
    const close = (): void => this.cancelEditing();
    if (e.isNew) {
      if (!r.title.trim()) return;
      this.store.addActivity(e.sectionId, newNodeFromEditor(r), close);
    } else if (e.nodeId) {
      const nodeId: string = e.nodeId;
      const current = this.store.sectionById(e.sectionId)?.activities.find(a => a.id === nodeId);
      if (!current) return;
      const dto = editedNodeFromEditor(r, current);
      // Availability travels on its own endpoint (T-41.3, PATCH /nodes/{id}/availability),
      // chained after the edit: if the edit fails, availability stays untouched.
      const availabilityChanged =
        r.available !== undefined && r.available !== (current.available ?? true);
      const saveAvailability = (): void => {
        if (availabilityChanged && r.available !== undefined) {
          this.store.updateAvailability(nodeId, r.available, close);
        } else {
          close();
        }
      };
      this.store.editActivity(e.sectionId, nodeId, dto, saveAvailability);
    }
  }
}
