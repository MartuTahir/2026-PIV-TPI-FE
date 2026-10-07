import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';

import { GenericBadge, GenericButton, GenericEmptyState, GenericSpinner } from '@2026-p4-fe/ui';

import { RoadmapDataPort } from '../../data-access/roadmap/roadmap-data.port';
import type { MaterialStatus, UnitMaterial } from '../../data-access/roadmap/roadmap.models';
import { materialTypeLabel } from '../../ui/labels';

type StatusTone = 'green' | 'neutral' | 'gold';

/** Backend problem type (suffix) of a student who is not enrolled in the course. */
const NOT_ENROLLED_CODE = 'student.not-enrolled';

const UNTITLED_MATERIAL = 'Material sin título';
const UNNAMED_UNIT = 'Unidad sin nombre';

/** Written status of each material state: never conveyed by color alone. */
const STATUS_VIEW: Record<MaterialStatus, { label: string; tone: StatusTone; message: string }> = {
  published: { label: 'Disponible', tone: 'green', message: '' },
  draft: { label: 'En borrador', tone: 'gold', message: 'En borrador, aún no disponible' },
  'not-available': {
    label: 'No disponible',
    tone: 'neutral',
    message: 'Material no disponible por ahora',
  },
  locked: {
    label: 'Bloqueado',
    tone: 'gold',
    message: 'Bloqueado: completá los requisitos de la unidad',
  },
};

/** One material, already resolved for the template. */
interface MaterialRow {
  nodeId: string;
  status: MaterialStatus;
  /** Absent for a locked or unavailable material: there is no data to show. */
  title: string | undefined;
  typeLabel: string | undefined;
  statusLabel: string;
  statusTone: StatusTone;
  message: string;
  material: UnitMaterial;
}

interface UnitView {
  sectionId: string;
  name: string;
  rows: MaterialRow[];
}

/**
 * Theory material of the course (Temple node of the 3D world), grouped by unit (T-46.2). The 3D
 * temple sends `openMaterials` and `world-3d-page` navigates here with the course id; the page
 * reads the real material through `RoadmapDataPort.getUnitMaterials`. Opening a material in the
 * embedded viewer and marking it as read belong to T-46.3 (see `openMaterial`).
 */
@Component({
  selector: 'app-materials-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, GenericBadge, GenericButton, GenericEmptyState, GenericSpinner],
  template: `
    <div class="materials">
      <nav class="materials-nav">
        <h1 class="materials-title">📜 MATERIAL TEÓRICO</h1>
        <a [routerLink]="backLink()" class="btn-back">← Volver al roadmap</a>
      </nav>
      <main class="materials-body">
        @if (!courseId()) {
          <generic-empty-state
            title="No elegiste un curso"
            description="Entrá al Templo desde el mundo de un curso para ver su material teórico."
          >
            <generic-button action variant="cyan" size="sm" routerLink="/roadmap/student">
              Volver a Mis clases
            </generic-button>
          </generic-empty-state>
        } @else if (materials.isLoading()) {
          <div class="state-center">
            <generic-spinner label="Cargando el material..." />
          </div>
        } @else if (materials.error()) {
          @if (notEnrolled()) {
            <generic-empty-state
              title="No estás inscripto en este curso"
              description="Solo los alumnos inscriptos pueden ver el material teórico."
            >
              <generic-button action variant="cyan" size="sm" routerLink="/roadmap/student">
                Volver a Mis clases
              </generic-button>
            </generic-empty-state>
          } @else {
            <generic-empty-state
              title="No pudimos cargar el material"
              description="Hubo un problema al consultar el material teórico. Volvé a intentarlo en unos segundos."
            >
              <generic-button action variant="ghost" size="sm" (click)="materials.reload()">
                Reintentar
              </generic-button>
            </generic-empty-state>
          }
        } @else if (units().length === 0) {
          <generic-empty-state
            title="Este curso todavía no tiene material"
            description="Cuando el equipo docente publique material teórico, lo vas a ver acá."
          />
        } @else {
          @for (unit of units(); track unit.sectionId) {
            <section class="section" [attr.aria-labelledby]="'unit-' + unit.sectionId">
              <h2 [id]="'unit-' + unit.sectionId">{{ unit.name }}</h2>
              @if (unit.rows.length === 0) {
                <p class="section-empty">Esta unidad todavía no tiene material.</p>
              } @else {
                <ul>
                  @for (row of unit.rows; track row.nodeId) {
                    <li class="material" [class.material-muted]="row.status !== 'published'">
                      <div class="material-main">
                        @if (row.title !== undefined) {
                          <strong>{{ row.title }}</strong>
                        }
                        @if (row.typeLabel !== undefined) {
                          <small>{{ row.typeLabel }}</small>
                        }
                        @if (row.message) {
                          <span class="material-message">{{ row.message }}</span>
                        }
                      </div>
                      <generic-badge [tone]="row.statusTone" size="sm">
                        {{ row.statusLabel }}
                      </generic-badge>
                      @if (row.status === 'published') {
                        <!-- Single hook for the "Abrir" action: T-46.3 enables it. -->
                        <generic-button
                          variant="cyan"
                          size="sm"
                          [disabled]="true"
                          [attr.aria-label]="'Abrir ' + row.title"
                          (click)="openMaterial(row.material)"
                        >
                          Abrir
                        </generic-button>
                      }
                    </li>
                  }
                </ul>
              }
            </section>
          }
        }
      </main>
    </div>
  `,
  styles: `
    .materials {
      min-height: 100vh;
      background: #1c1e2b;
      color: #fff;
    }
    .materials-nav {
      position: sticky;
      top: 0;
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0.7rem 1rem;
      background: rgba(10, 10, 18, 0.9);
      border-bottom: 2px solid rgba(255, 255, 255, 0.1);
      backdrop-filter: blur(4px);
    }
    .materials-title {
      margin: 0;
      font-size: 0.8rem;
      font-weight: 400;
      letter-spacing: 0.15em;
    }
    .btn-back {
      padding: 0.4rem 0.8rem;
      border: 1px solid rgba(255, 255, 255, 0.25);
      border-radius: 0.4rem;
      background: rgba(30, 30, 45, 0.8);
      color: #fff;
      font-size: 0.75rem;
      text-decoration: none;
    }
    .btn-back:hover {
      background: rgba(30, 30, 45, 1);
    }
    .btn-back:focus-visible {
      outline: 2px solid #fff;
      outline-offset: 2px;
    }
    .materials-body {
      max-width: 48rem;
      margin: 0 auto;
      padding: 1.5rem 1rem 3rem;
      display: flex;
      flex-direction: column;
      gap: 1.2rem;
    }
    .state-center {
      display: flex;
      justify-content: center;
      padding: 3rem 0;
    }
    .section {
      border: 2px solid rgba(255, 255, 255, 0.1);
      border-radius: 0.6rem;
      padding: 1rem 1.2rem;
      background: rgba(0, 0, 0, 0.3);
    }
    .section h2 {
      margin: 0 0 0.8rem;
      font-size: 1.05rem;
    }
    .section-empty {
      margin: 0;
      font-size: 0.8rem;
      opacity: 0.7;
    }
    .section ul {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      flex-direction: column;
      gap: 0.6rem;
    }
    .material {
      display: flex;
      gap: 0.7rem;
      align-items: center;
      padding: 0.5rem 0.6rem;
      border: 1px solid rgba(255, 255, 255, 0.1);
      border-radius: 0.4rem;
    }
    .material-muted {
      border-style: dashed;
      opacity: 0.85;
    }
    .material-main {
      display: flex;
      flex: 1;
      flex-direction: column;
      gap: 0.15rem;
    }
    .material small {
      opacity: 0.7;
      font-size: 0.72rem;
    }
    .material-message {
      font-size: 0.78rem;
    }
  `,
})
export class MaterialsPageComponent {
  private readonly port = inject(RoadmapDataPort);

  /** Course id (`courseCohortId`) from the route `student/materials/:id`; absent without it. */
  readonly id = input<string>();

  protected readonly courseId = computed((): string => this.id()?.trim() ?? '');

  protected readonly materials = rxResource({
    params: () => (this.courseId() ? { courseCohortId: this.courseId() } : undefined),
    stream: ({ params }) => this.port.getUnitMaterials(params.courseCohortId),
  });

  protected readonly backLink = computed((): string[] =>
    this.courseId() ? ['/roadmap/student/course', this.courseId()] : ['/roadmap/student'],
  );

  protected readonly notEnrolled = computed((): boolean => {
    return hasCode(this.materials.error(), NOT_ENROLLED_CODE);
  });

  /** Units in the backend order; empty while there is no material in any of them. */
  protected readonly units = computed((): UnitView[] => {
    if (!this.materials.hasValue()) return [];
    const units = this.materials.value().units.map((unit): UnitView => ({
      sectionId: unit.sectionId,
      name: unit.name || UNNAMED_UNIT,
      rows: unit.materials.map(toRow),
    }));
    return units.some(unit => unit.rows.length > 0) ? units : [];
  });

  /**
   * Hook for the "Abrir" action of a published material. T-46.3 implements it: it opens
   * `material.accessUrl` in the embedded viewer and marks `material.nodeId` as read.
   */
  protected openMaterial(material: UnitMaterial): void {
    void material;
  }
}

/** Whether an error (or the `cause` a resource wraps it in) carries the given problem code. */
function hasCode(error: unknown, code: string): boolean {
  if (typeof error !== 'object' || error === null) return false;
  if ('code' in error && error.code === code) return true;
  return 'cause' in error && hasCode(error.cause, code);
}

/** Title of a visible material; an empty one reads as untitled. */
function titleOf(material: UnitMaterial): string {
  const title = material.title?.trim() ?? '';
  return title.length > 0 ? title : UNTITLED_MATERIAL;
}

/** Defensive: a status outside the union (a stale mapper, a test double) reads as not available. */
function toRow(raw: UnitMaterial): MaterialRow {
  const material: UnitMaterial =
    raw.status in STATUS_VIEW ? raw : { ...raw, status: 'not-available' };
  const view = STATUS_VIEW[material.status];
  const hasData = material.status === 'published' || material.status === 'draft';
  return {
    nodeId: material.nodeId,
    status: material.status,
    title: hasData ? titleOf(material) : undefined,
    typeLabel: hasData ? materialTypeLabel(material.type) : undefined,
    statusLabel: view.label,
    statusTone: view.tone,
    message: view.message,
    material,
  };
}
