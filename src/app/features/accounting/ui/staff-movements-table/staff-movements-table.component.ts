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
  GenericAvatar,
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
  coinsBalanceAfter,
  staffMovementParts,
  staffPartRank,
  type BackendSale,
  type StaffMovement,
} from '../../data-access/staff-economy';
import { MANUAL_GRANT_TYPES } from '../../data-access/without-ids';

/** A movement with what other services say about it: who, and what it is called. */
export interface StaffMovementRow extends StaffMovement {
  student: string;
  studentNumber: string | null;
  title: string;
  /** What a direct purchase bought, when Mercado answered. */
  sale: BackendSale | null;
  /** Name of who made a manual adjustment, when they take part in the course. */
  requester?: string | null;
  /** The parts the amount column shows; all of them when missing. The detail shows them all. */
  amounts?: readonly StaffMovement[];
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
    GenericAvatar,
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
  /**
   * False when every row is of one student, as in the list of a student: the column of the student
   * and the button to see all of their movements are left out.
   */
  readonly showStudent = input(true);
  /** Prefix of the ids of the rows, so two tables on one page never share an id. */
  readonly idPrefix = input('');

  /** The movement whose detail just opened, or null when it closed. */
  readonly opened = output<StaffMovementRow | null>();
  /** Asks for every movement of the student of a row, from the button of its detail. */
  readonly studentPicked = output<StaffMovementRow>();

  private readonly movementIds = computed(() =>
    this.movements()
      .map(movement => movement.id)
      .join(),
  );
  private readonly byId = computed(() => new Map(this.movements().map(m => [m.id, m])));
  /** The row of each movement, also of one joined under another (the life a reversal undid). */
  private readonly rowOf = computed(
    () =>
      new Map(
        this.movements().flatMap(row =>
          staffMovementParts(row).map(part => [part.id, row] as const),
        ),
      ),
  );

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
      ...(this.showStudent() ? [{ key: 'student', header: header('student') }] : []),
      { key: 'movement', header: header('movement') },
      { key: 'amount', header: header('amount'), align: 'right' },
      { key: 'balance', header: header('balance'), align: 'right' },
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
    const col = (key: string): string => this.i18n.t(`accounting.staffEconomy.col.${key}`);
    // The row cuts them to one line: here they read whole.
    const items: GenericDataItem[] = [{ label: col('detail'), value: m.title, wide: true }];
    if (this.showStudent()) items.push({ label: col('student'), value: this.studentText(m) });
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
    for (const leg of m.legs ?? []) {
      if (leg.resource !== 'items') continue;
      // What the purchase gave, or the charge the challenge spent or gave back.
      items.push(
        leg.movementType === 'ACQUIRED'
          ? {
              label: old('item'),
              value: `${leg.itemName ?? old('itemFallback')} · ${this.units(leg.amount ?? 1)}`,
            }
          : {
              label: old('movedItem'),
              value: this.i18n.t(leg.titleKey, { item: leg.itemName ?? '' }),
            },
      );
    }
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
    // Who asked a reversal, or made a manual adjustment: their name when they take part in the
    // course, else their role (an admin outside the cohort). Never their id.
    const role =
      m.requestedByRole && REQUESTERS.has(m.requestedByRole)
        ? label(`role.${m.requestedByRole}`)
        : null;
    const author = m.requester ?? role;
    if (author) {
      items.push({
        label: label(MANUAL_GRANT_TYPES.has(m.movementType) ? 'madeBy' : 'requestedBy'),
        value: author,
      });
    }
    // The balance after each ledger the transaction moved: the coins, and the lives it bought.
    for (const part of staffMovementParts(m)) {
      if (part.after !== null) {
        items.push({
          label: label(part.resource === 'coins' ? 'balanceAfter' : 'livesAfter'),
          value: this.number(part.after),
        });
      }
    }
    items.push({ label: old('date'), value: this.when(m) });
    if (m.resource !== 'items') {
      items.push({
        label: old('status'),
        value: this.linkOf(m, 'reversedBy') ? old('reversed') : label('active'),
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
    const target = this.rowOf().get(id);
    if (!target) return;
    this.expanded.set([target.id]);
    this.opened.emit(target);
    afterNextRender(
      () => {
        const button = this.host.nativeElement.querySelector<HTMLElement>(
          `[id="${this.idPrefix()}more-${target.id}"]`,
        );
        button?.scrollIntoView({ block: 'center' });
        button?.focus({ preventScroll: true });
      },
      { injector: this.injector },
    );
  }

  /**
   * The other end of a reversal of any part of the row: a joined row can be the reversal of a
   * whole challenge, or a purchase whose life was undone. Null when no part has one.
   */
  protected linkOf(movement: StaffMovementRow, kind: 'reversedBy' | 'reverts'): string | null {
    return staffMovementParts(movement).find(part => part[kind])?.[kind] ?? null;
  }

  /** True when the other end of a reversal is on this page, and in another row. */
  protected isLoaded(id: string, from: StaffMovementRow): boolean {
    const row = this.rowOf().get(id);
    return !!row && row !== from;
  }

  /** "Este movimiento se revirtió el …", without the day when the reversal is on another page. */
  protected linkedText(kind: 'reversed' | 'reverts', id: string): string {
    const other = this.rowOf().get(id);
    return other
      ? this.i18n.t(`accounting.staffEconomy.linked.${kind}At`, { date: this.when(other) })
      : this.i18n.t(`accounting.staffEconomy.linked.${kind}`);
  }

  protected when(movement: StaffMovementRow): string {
    return formatInstant(movement.occurredAt, DATE_TIME, this.i18n.locale(), ARGENTINA_TIME_ZONE);
  }

  /** Name and file number, the full text of a student cell that may be cut. */
  protected studentText(movement: StaffMovementRow): string {
    return movement.studentNumber
      ? `${movement.student} (${movement.studentNumber})`
      : movement.student;
  }

  /**
   * Coins of the student right after the transaction, formatted; null when it moved no coins. A
   * balance of 0 reads "0", so the template can tell it from null.
   */
  protected balanceOf(movement: StaffMovementRow): string | null {
    const balance = coinsBalanceAfter(movement);
    return balance === null ? null : this.number(balance);
  }

  protected signed(value: number): string {
    if (value === 0) return '0';
    return `${value > 0 ? '+' : '−'}${this.number(Math.abs(value))}`;
  }

  /**
   * What a row moved, one entry per ledger: the coins of a purchase and the item it gave. The row
   * shows what its filter picked (only the item, under "Ítems"); the detail shows everything.
   */
  protected parts(movement: StaffMovementRow, inline = false): readonly StaffMovement[] {
    const parts = inline && movement.amounts ? movement.amounts : staffMovementParts(movement);
    // The coins first, then the lives, then the items: the order that heads the row.
    return [...parts].sort((a, b) => staffPartRank(a) - staffPartRank(b));
  }

  /**
   * The amounts of a row in two lines at most: the coins on top, everything else below. Without
   * coins the first amount takes the top line. The row never grows past two lines.
   */
  protected lines(movement: StaffMovementRow): (readonly StaffMovement[])[] {
    const parts = this.parts(movement, true);
    const coins = parts.filter(part => part.resource === 'coins');
    const top = coins.length ? coins : parts.slice(0, 1);
    const rest = parts.filter(part => !top.includes(part));
    return rest.length ? [top, rest] : [top];
  }

  protected unit(movement: StaffMovement): string {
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
