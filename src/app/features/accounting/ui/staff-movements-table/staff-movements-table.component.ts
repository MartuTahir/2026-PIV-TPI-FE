import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  linkedSignal,
  output,
} from '@angular/core';

import {
  GenericBadge,
  GenericButtonStyle,
  GenericDataList,
  GenericIcon,
  GenericItemIcon,
  GenericTable,
  GenericTableCell,
  GenericTableRowDetail,
  type GenericDataItem,
  type GenericTableColumn,
  type GenericTableRow,
} from '@2026-p4-fe/ui';

import { formatInstant } from '../../../../core/format';
import { I18nPort, TPipe } from '../../../../core/i18n';
import {
  ARGENTINA_TIME_ZONE,
  type BackendSale,
  type StaffMovement,
} from '../../data-access/staff-economy';

/** A movement with what other services say about it: who, and what it is called. */
export interface StaffMovementRow extends StaffMovement {
  student: string;
  studentNumber: string | null;
  title: string;
  /** What a direct purchase bought, when Mercado answered. */
  sale: BackendSale | null;
}

/** Always this pattern, on a 24-hour clock: the handoff fixes it for this screen. */
const DATE_TIME = 'dd/MM/yyyy HH:mm';

/** Roles a reversal can be asked by; another one leaves the field out. */
const REQUESTERS: ReadonlySet<string> = new Set(['PROFESSOR', 'ADMIN', 'GESTOR']);

/**
 * Movements of a course, read only: one row per movement, with its detail opening under it. No id
 * is ever shown, and a free text only in a reversal. The "Más info" button replaces the toggle of
 * the kit table so it sits on the right, like the list of movements of the student.
 */
@Component({
  selector: 'app-staff-movements-table',
  imports: [
    NgTemplateOutlet,
    GenericBadge,
    GenericButtonStyle,
    GenericDataList,
    GenericIcon,
    GenericItemIcon,
    GenericTable,
    GenericTableCell,
    GenericTableRowDetail,
    TPipe,
  ],
  templateUrl: './staff-movements-table.component.html',
  styleUrl: './staff-movements-table.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StaffMovementsTableComponent {
  private readonly i18n = inject(I18nPort);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  readonly movements = input.required<readonly StaffMovementRow[]>();
  /** Challenge title by attempt id in lower case; a missing one leaves the field out. */
  readonly challengeTitles = input<ReadonlyMap<string, string>>(new Map());

  /** The movement whose detail just opened, or null when it closed. */
  readonly opened = output<StaffMovementRow | null>();

  private readonly movementIds = computed(() =>
    this.movements()
      .map(movement => movement.id)
      .join(),
  );
  private readonly byId = computed(() => new Map(this.movements().map(m => [m.id, m])));

  /**
   * Key of the open row, as the kit keeps it. It closes when other movements arrive, not when the
   * same ones do: the page rebuilds them each time Mercado, the roster or the language answers.
   */
  protected readonly expanded = linkedSignal<string, string[]>({
    source: this.movementIds,
    computation: () => [],
  });
  protected readonly open = computed(() => this.byId().get(this.expanded()[0] ?? '') ?? null);

  protected readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    const header = (key: string): string => this.i18n.t(`accounting.staffEconomy.col.${key}`);
    return [
      { key: 'date', header: header('date') },
      { key: 'student', header: header('student') },
      { key: 'type', header: header('type') },
      { key: 'detail', header: header('detail') },
      { key: 'amount', header: header('amount'), align: 'right' },
      // The button of each row names itself: the column needs no title on screen.
      { key: 'more', header: '', align: 'right' },
    ];
  });

  /** Only the keys: the cells read each movement by its key, so the same ones keep the same rows. */
  protected readonly rows = computed<GenericTableRow[]>(() => {
    const ids = this.movementIds();
    return ids ? ids.split(',').map(id => ({ id })) : [];
  });

  protected readonly fields = computed<GenericDataItem[]>(() => {
    const m = this.open();
    if (!m) return [];
    this.i18n.lang();
    const label = (key: string): string => this.i18n.t(`accounting.staffEconomy.detail.${key}`);
    const old = (key: string): string => this.i18n.t(`accounting.movements.detail.${key}`);
    const items: GenericDataItem[] = [];
    const challenge = m.attemptId && this.challengeTitles().get(m.attemptId.toLowerCase());
    if (challenge) items.push({ label: label('challenge'), value: challenge });
    if (m.outcome) {
      items.push({ label: label('outcome'), value: label(m.outcome) });
    }
    if (m.sale) {
      items.push({
        label: old('item'),
        value: `${m.sale.itemName ?? old('itemFallback')} · ${this.units(m.sale.units)}`,
      });
    }
    if (m.itemName) items.push({ label: old('movedItem'), value: m.itemName });
    if (m.charges) {
      items.push({
        label: label('charges'),
        value: this.i18n.t('accounting.staffEconomy.detail.chargesOf', {
          left: m.charges.left,
          max: m.charges.max,
        }),
      });
    }
    if (m.reason) items.push({ label: label('reason'), value: m.reason, wide: true });
    if (m.requestedByRole && REQUESTERS.has(m.requestedByRole)) {
      items.push({
        label: label('requestedBy'),
        value: label(`role.${m.requestedByRole}`),
      });
    }
    if (m.after !== null) {
      items.push({
        label: label(m.resource === 'coins' ? 'balanceAfter' : 'livesAfter'),
        value: this.number(m.after),
      });
    }
    items.push({ label: old('date'), value: this.when(m) });
    if (m.resource !== 'items') {
      items.push({
        label: old('status'),
        value: m.reversedBy ? old('reversed') : label('active'),
      });
    }
    return items;
  });

  /** The row of a table row: the kit only carries flat rows, and this one has its key. */
  protected movement(row: GenericTableRow): StaffMovementRow | null {
    return this.byId().get(String(row['id'])) ?? null;
  }

  protected isOpen(id: string): boolean {
    return this.expanded()[0] === id;
  }

  protected toggle(movement: StaffMovementRow): void {
    const open = this.isOpen(movement.id) ? null : movement;
    this.expanded.set(open ? [open.id] : []);
    this.opened.emit(open);
  }

  /** Opens the other end of a reversal, which is on this page, and takes the focus to its row. */
  protected goTo(id: string): void {
    const target = this.byId().get(id);
    if (!target) return;
    this.expanded.set([id]);
    this.opened.emit(target);
    afterNextRender(
      () => {
        const button = this.host.nativeElement.querySelector<HTMLElement>(`[id="more-${id}"]`);
        button?.scrollIntoView({ block: 'center' });
        button?.focus({ preventScroll: true });
      },
      { injector: this.injector },
    );
  }

  protected isLoaded(id: string): boolean {
    return this.byId().has(id);
  }

  /** "Este movimiento se revirtió el …", without the day when the reversal is on another page. */
  protected linkedText(kind: 'reversed' | 'reverts', id: string): string {
    const other = this.byId().get(id);
    return other
      ? this.i18n.t(`accounting.staffEconomy.linked.${kind}At`, { date: this.when(other) })
      : this.i18n.t(`accounting.staffEconomy.linked.${kind}`);
  }

  protected when(movement: StaffMovementRow): string {
    return formatInstant(movement.occurredAt, DATE_TIME, this.i18n.locale(), ARGENTINA_TIME_ZONE);
  }

  protected signed(value: number): string {
    if (value === 0) return '0';
    return `${value > 0 ? '+' : '−'}${this.number(Math.abs(value))}`;
  }

  protected unit(movement: StaffMovementRow): string {
    const one = Math.abs(movement.amount ?? 0) === 1;
    if (movement.item) {
      return this.i18n.t(
        `accounting.itemLedger.units.${movement.item.unit}${one ? 'One' : 'Other'}`,
      );
    }
    const name = movement.resource === 'lives' ? 'life' : 'coin';
    return this.i18n.t(`accounting.movements.units.${name}${one ? 'One' : 'Other'}`);
  }

  private number(value: number): string {
    return new Intl.NumberFormat(this.i18n.locale()).format(value);
  }

  private units(count: number): string {
    const unit = this.i18n.t(`accounting.itemLedger.units.unit${count === 1 ? 'One' : 'Other'}`);
    return `${this.number(count)} ${unit}`;
  }
}
