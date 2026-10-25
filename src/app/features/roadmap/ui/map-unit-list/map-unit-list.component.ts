import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericDisclosure,
  GenericTable,
  GenericTableCell,
  type GenericTableColumn,
  type GenericTableRow,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';

/** One node of a unit, already resolved for the list: the list never works out the graph itself. */
export interface MapListNode {
  id: string;
  name: string;
  /** Place of the node inside its unit, as the map draws it. */
  position: number;
  /** Kind of node in words (`Contenido`, `Desafío teórico`, `Inicio de la unidad`). */
  typeLabel: string;
  /** Requirement of the node in words (`Obligatorio`, `Opcional`); empty for a boundary. */
  requirementLabel: string;
  /** Whether the side panel is showing this node right now. */
  selected: boolean;
}

/** One unit of the roadmap with its nodes, as the editable list shows it. */
export interface MapListUnit {
  id: string;
  /** Roman numeral the map writes inside the circle: the same identifier, never colour alone. */
  code: string;
  name: string;
  /** False when the course hides the unit from the students (the teacher still edits it). */
  hidden: boolean;
  nodes: readonly MapListNode[];
}

/** A unit of the list with what the template renders around its table. */
interface MapListGroup {
  id: string;
  title: string;
  summary: string;
  hidden: boolean;
  rows: GenericTableRow[];
}

/**
 * The accessible, text-only view of the course map (teacher): the same units and nodes the graph
 * draws, as a list of disclosures with one table each. It is a presentation change only, so a row
 * selects the same node `select(id)` selects on the canvas and the side panel edits it as usual.
 *
 * The unit is announced with its roman numeral, the one written inside its circle: colour is
 * never the only difference between two units, here or on the map.
 */
@Component({
  selector: 'app-map-unit-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [GenericBadge, GenericButton, GenericDisclosure, GenericTable, GenericTableCell, TPipe],
  styleUrl: './map-unit-list.component.css',
  template: `
    <ul class="unit-list">
      @for (group of groups(); track group.id) {
        <li>
          <generic-disclosure [title]="group.title" [summary]="group.summary">
            @if (group.hidden) {
              <generic-badge class="unit-hidden" tone="gold" appearance="outline" size="sm">
                {{ 'courseMap.hiddenUnit' | t }}
              </generic-badge>
            }
            @if (group.rows.length > 0) {
              <generic-table
                [caption]="'courseMap.listTableCaption' | t: { name: group.title }"
                [columns]="columns()"
                [rows]="group.rows"
                [searchable]="false"
                [pageSize]="group.rows.length"
              >
                <ng-template genericTableCell="position" let-row>
                  {{ positionOf(row) }}
                </ng-template>

                <ng-template genericTableCell="name" let-row>
                  <generic-button
                    class="node-name"
                    variant="link"
                    size="sm"
                    [ariaLabel]="'courseMap.listOpen' | t: { name: nameOf(row) }"
                    (click)="nodeSelected.emit(idOf(row))"
                  >
                    {{ nameOf(row) }}
                  </generic-button>
                  @if (row['selected'] === true) {
                    <generic-badge tone="gold" size="sm">
                      {{ 'courseMap.listSelected' | t }}
                    </generic-badge>
                  }
                </ng-template>

                <ng-template genericTableCell="type" let-row>
                  {{ typeOf(row) }}
                </ng-template>

                <ng-template genericTableCell="requirement" let-row>
                  {{ requirementOf(row) }}
                </ng-template>
              </generic-table>
            } @else {
              <p class="unit-empty">{{ 'courseMap.emptyUnitNotice' | t }}</p>
            }
          </generic-disclosure>
        </li>
      } @empty {
        <li>
          <p class="unit-empty">{{ 'courseMap.listEmpty' | t }}</p>
        </li>
      }
    </ul>
  `,
})
export class MapUnitListComponent {
  private readonly i18n = inject(I18nPort);

  readonly units = input.required<readonly MapListUnit[]>();

  /** Node the teacher picked: the page selects it, exactly as a click on its circle would. */
  readonly nodeSelected = output<string>();

  /** The units with their rows ready to render, so the template builds no array per check. */
  protected readonly groups = computed<MapListGroup[]>(() => {
    this.i18n.lang();
    return this.units().map(unit => ({
      id: unit.id,
      // Same identifier as the circle: the numeral comes first, so it reads before the name.
      title: `${unit.code} · ${unit.name}`,
      summary: this.i18n.t('courseMap.nodesBadgeLabel', { n: unit.nodes.length }),
      hidden: unit.hidden,
      rows: unit.nodes.map(
        (node): GenericTableRow => ({
          id: node.id,
          position: node.position,
          name: node.name,
          typeLabel: node.typeLabel,
          requirementLabel: node.requirementLabel,
          selected: node.selected,
        }),
      ),
    }));
  });

  protected readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    return [
      {
        key: 'position',
        header: this.i18n.t('courseMap.listColumnPosition'),
        align: 'right',
      },
      { key: 'name', header: this.i18n.t('courseMap.listColumnName') },
      { key: 'type', header: this.i18n.t('courseMap.listColumnType') },
      { key: 'requirement', header: this.i18n.t('courseMap.listColumnRequirement') },
    ];
  });

  protected nameOf(row: GenericTableRow): string {
    return String(row['name'] ?? '');
  }

  protected idOf(row: GenericTableRow): string {
    return String(row['id'] ?? '');
  }

  protected positionOf(row: GenericTableRow): number {
    return Number(row['position'] ?? 0);
  }

  protected typeOf(row: GenericTableRow): string {
    return String(row['typeLabel'] ?? '');
  }

  protected requirementOf(row: GenericTableRow): string {
    return String(row['requirementLabel'] ?? '');
  }
}
