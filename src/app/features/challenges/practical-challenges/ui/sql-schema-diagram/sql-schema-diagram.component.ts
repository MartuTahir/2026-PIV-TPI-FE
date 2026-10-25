import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';

import { GenericDisclosure } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';

import { SqlTable } from '../../data-access/sql-attempt.models';
import {
  BOX_HEADER,
  DiagramBox,
  DiagramColumn,
  SchemaDiagram,
  baseTypeOf,
  buildSchemaDiagram,
} from '../../data-access/sql-schema-diagram';

/** A table of the text version. */
interface TextTable {
  readonly name: string;
  readonly columns: readonly string[];
}

/** Width of a character of the type text, in the units of the view box. */
const TYPE_CHAR_WIDTH = 8;

let nextId = 0;

/**
 * Diagram of the tables of the exercise: one box per table with its columns,
 * their base type, a key on the primary keys and an FK tag on the foreign
 * keys, and a line per reference labelled 1 (referenced side) and N (side of
 * the foreign key). It is an SVG drawn here, from the tables the service
 * sends. The picture has a full description for screen readers and an
 * equivalent list of tables, columns and relations: nothing is told by color
 * alone, since keys and references carry a shape and a text.
 */
@Component({
  selector: 'app-sql-schema-diagram',
  imports: [GenericDisclosure, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="frame">
      <svg
        class="picture"
        role="img"
        preserveAspectRatio="xMinYMin meet"
        [class.natural]="naturalSize()"
        [attr.width]="naturalSize() ? diagram().width : null"
        [attr.height]="naturalSize() ? diagram().height : null"
        [attr.viewBox]="'0 0 ' + diagram().width + ' ' + diagram().height"
        [attr.aria-label]="'sqlAttempt.diagram.label' | t"
        [attr.aria-describedby]="descriptionId"
      >
        @for (link of diagram().links; track link.id) {
          <path class="link" [attr.d]="link.path" fill="none" />
          <text class="cardinality" [attr.x]="link.manyLabel.x" [attr.y]="link.manyLabel.y">N</text>
          <text class="cardinality" [attr.x]="link.oneLabel.x" [attr.y]="link.oneLabel.y">1</text>
        }
        @for (box of diagram().boxes; track box.name) {
          <g>
            <rect
              class="box"
              [attr.x]="box.x"
              [attr.y]="box.y"
              [attr.width]="box.width"
              [attr.height]="box.height"
              rx="4"
            />
            <rect
              class="head"
              [attr.x]="box.x"
              [attr.y]="box.y"
              [attr.width]="box.width"
              [attr.height]="headerHeight"
              rx="4"
            />
            <text class="name" [attr.x]="box.x + 12" [attr.y]="box.y + headerHeight / 2 + 4">
              {{ box.name }}
            </text>
            @for (column of box.columns; track column.name) {
              @if (column.primaryKey) {
                <!-- Key icon: a ring and a stem with two teeth. -->
                <g class="key">
                  <circle [attr.cx]="box.x + 14" [attr.cy]="column.y" r="3.5" fill="none" />
                  <path
                    [attr.d]="
                      'M ' + (box.x + 17.5) + ' ' + column.y + ' h 8 m -2 0 v 3 m -3 -3 v 2.5'
                    "
                    fill="none"
                  />
                </g>
              }
              <text class="column" [attr.x]="box.x + 32" [attr.y]="column.y + 4">
                {{ column.name }}
              </text>
              <text class="type" [attr.x]="box.x + box.width - 12" [attr.y]="column.y + 4">
                {{ column.baseType }}
              </text>
              @if (column.foreignKey) {
                <g>
                  <rect
                    class="fk"
                    [attr.x]="fkX(box, column)"
                    [attr.y]="column.y - 7"
                    width="20"
                    height="14"
                    rx="3"
                  />
                  <text class="fk-text" [attr.x]="fkX(box, column) + 10" [attr.y]="column.y + 3">
                    FK
                  </text>
                </g>
              }
            }
          </g>
        }
      </svg>
    </div>
    <p class="visually-hidden" [id]="descriptionId">{{ summary() }}</p>
    @if (textVersion()) {
      <generic-disclosure [title]="'sqlAttempt.diagram.textTitle' | t" [(open)]="textOpen">
        <ul class="text-tables">
          @for (table of textTables(); track table.name) {
            <li>
              <strong>{{ table.name }}</strong>
              <ul>
                @for (column of table.columns; track $index) {
                  <li>{{ column }}</li>
                }
              </ul>
            </li>
          }
        </ul>
        <p class="relations-title">{{ 'sqlAttempt.diagram.relationsTitle' | t }}</p>
        @if (relations().length === 0) {
          <p>{{ 'sqlAttempt.diagram.noRelations' | t }}</p>
        } @else {
          <ul>
            @for (relation of relations(); track $index) {
              <li>{{ relation }}</li>
            }
          </ul>
        }
      </generic-disclosure>
    }
  `,
  styleUrl: './sql-schema-diagram.component.css',
})
export class SqlSchemaDiagramComponent {
  /** Tables of the visible dataset. */
  readonly tables = input.required<readonly SqlTable[]>();

  /** Draws the picture at its own size instead of the width of its box, to zoom and pan it. */
  readonly naturalSize = input(false);

  /** Whether the list of tables and relations follows the picture; off when the host has one. */
  readonly textVersion = input(true);

  protected readonly headerHeight = BOX_HEADER;

  /**
   * Where the FK tag starts: just before the type, which is right-aligned, so the column name,
   * the tag and the type never overlap.
   * @param box the box of the table
   * @param column the column the tag belongs to
   * @returns the x of the tag
   */
  protected fkX(box: DiagramBox, column: DiagramColumn): number {
    return box.x + box.width - 12 - column.baseType.length * TYPE_CHAR_WIDTH - 26;
  }
  protected readonly descriptionId = `sql-diagram-description-${nextId++}`;
  /** The text version starts closed: the picture is the main thing. */
  protected readonly textOpen = signal(false);

  private readonly i18n = inject(I18nPort);

  protected readonly diagram = computed<SchemaDiagram>(() => buildSchemaDiagram(this.tables()));

  /** Each table with one sentence per column. */
  protected readonly textTables = computed<TextTable[]>(() => {
    this.i18n.lang();
    return this.tables().map(table => ({
      name: table.name,
      columns: table.columns.map(column => {
        const flags = [
          column.primaryKey ? this.i18n.t('sqlAttempt.diagram.primaryKey') : '',
          column.references
            ? this.i18n.t('sqlAttempt.diagram.foreignKey', {
                table: column.references.table,
                column: column.references.column,
              })
            : '',
        ].filter(Boolean);
        return [`${column.name} ${baseTypeOf(column.type)}`, ...flags].join(' · ');
      }),
    }));
  });

  /** One sentence per reference, with its cardinality. */
  protected readonly relations = computed<string[]>(() => {
    this.i18n.lang();
    return this.diagram().links.map(link =>
      this.i18n.t('sqlAttempt.diagram.relation', {
        fromTable: link.fromTable,
        fromColumn: link.fromColumn,
        toTable: link.toTable,
        toColumn: link.toColumn,
      }),
    );
  });

  /** The whole diagram in words, for the screen reader. */
  protected readonly summary = computed(() => {
    this.i18n.lang();
    const tables = this.textTables()
      .map(table => `${table.name}: ${table.columns.join('; ')}.`)
      .join(' ');
    const relations = this.relations().length
      ? this.relations().join(' ')
      : this.i18n.t('sqlAttempt.diagram.noRelations');
    return `${this.i18n.t('sqlAttempt.diagram.intro', { count: this.tables().length })} ${tables} ${relations}`;
  });
}
