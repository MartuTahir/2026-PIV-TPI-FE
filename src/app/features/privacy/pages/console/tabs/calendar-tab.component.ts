import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';

import {
  GenericButton,
  GenericInput,
  GenericTable,
  type GenericTableAction,
  type GenericTableColumn,
} from '@2026-p4-fe/ui';

import { ErrorStateComponent } from '../../../../../core/ui/error-state/error-state.component';
import { I18nPort, TPipe } from '../../../../../core/i18n';
import { PermissionsService } from '../../../../../core/services/permissions.service';
import { createConfirmFlow } from '../../../data-access/confirm-flow';
import { PrivacyConsoleApi } from '../../../data-access/privacy-console.api';
import type { CalendarDay, PrivacyScope } from '../../../data-access/privacy.models';
import { ConfirmFlowDialogComponent } from '../../../ui/confirm-flow-dialog/confirm-flow-dialog.component';
import { PrivacyPager } from '../../../data-access/privacy-pager';
import { safeValue } from '../../../data-access/safe-value';

/**
 * Business calendar of the institution: the holidays that do not count toward the 5 business days a
 * request has. Saving replaces the list and asks the double confirmation.
 */
@Component({
  selector: 'app-privacy-calendar-tab',
  standalone: true,
  imports: [
    ConfirmFlowDialogComponent,
    ErrorStateComponent,
    GenericButton,
    GenericInput,
    GenericTable,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (calendar.error()) {
      <app-error-state
        [description]="'privacy.calendar.loadError' | t"
        [retryLabel]="'common.actions.retry' | t"
        (retry)="calendar.reload()"
      />
    } @else {
      <div class="add">
        <generic-input
          type="date"
          [label]="'privacy.calendar.day' | t"
          [value]="newDay()"
          (valueChange)="newDay.set($event)"
        />
        <generic-input
          [label]="'privacy.calendar.description' | t"
          [value]="newDescription()"
          (valueChange)="newDescription.set($event)"
        />
        <generic-button
          variant="secondary"
          [disabled]="!canWrite() || !newDay() || !newDescription().trim()"
          (click)="add()"
        >
          {{ 'privacy.calendar.add' | t }}
        </generic-button>
      </div>
      @if (canWrite() && (!newDay() || !newDescription().trim())) {
        <p class="reason">{{ 'privacy.reasons.calendarAdd' | t }}</p>
      }
      <generic-table
        [columns]="columns()"
        [rows]="rows()"
        [actions]="actions()"
        [actionsHeader]="pager.actionsHeader()"
        [pageSize]="8"
        [pageSizeOptions]="pager.sizes"
        [paginationLabels]="pager.labels()"
        [searchPlaceholder]="pager.search()"
        [rangeLabel]="pager.range()"
        [caption]="'privacy.calendar.caption' | t"
        [emptyMessage]="'privacy.calendar.empty' | t"
        (actionClick)="remove($any($event).row['day'])"
      />
      <div class="actions">
        @if (canWrite() && !dirty()) {
          <p class="reason">{{ 'privacy.reasons.calendarSave' | t }}</p>
        }
        <generic-button variant="primary" [disabled]="!canWrite() || !dirty()" (click)="save()">
          {{ 'privacy.calendar.save' | t }}
        </generic-button>
      </div>
    }
    <app-confirm-flow-dialog [flow]="flow" />
  `,
  styleUrl: './calendar-tab.component.css',
})
export class CalendarTabComponent {
  protected readonly pager = inject(PrivacyPager);
  private readonly api = inject(PrivacyConsoleApi);
  private readonly i18n = inject(I18nPort);
  private readonly permissions = inject(PermissionsService);
  protected readonly flow = createConfirmFlow();

  readonly scope = input.required<PrivacyScope>();
  protected readonly calendar = this.api.calendarResource(this.scope);

  protected readonly days = signal<readonly CalendarDay[]>([]);
  protected readonly newDay = signal('');
  protected readonly newDescription = signal('');
  protected readonly canWrite = computed(() =>
    this.permissions.can(this.scope() === 'platform' ? 'writePlatformRetention' : 'writeRetention'),
  );
  protected readonly dirty = computed(
    () => JSON.stringify(this.days()) !== JSON.stringify(safeValue(this.calendar)?.days ?? []),
  );

  constructor() {
    effect(() => {
      const days = safeValue(this.calendar)?.days;
      untracked(() => this.days.set(days ?? []));
    });
  }

  protected readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    return [
      { key: 'dayLabel', header: this.i18n.t('privacy.calendar.day'), priority: 'primary' },
      {
        key: 'description',
        header: this.i18n.t('privacy.calendar.description'),
        priority: 'primary',
      },
    ];
  });
  protected readonly actions = computed<GenericTableAction[]>(() => {
    this.i18n.lang();
    return [
      {
        id: 'remove',
        label: this.i18n.t('privacy.calendar.remove'),
        icon: 'trash',
        danger: true,
        hidden: !this.canWrite(),
      },
    ];
  });
  protected readonly rows = computed(() =>
    [...this.days()]
      .sort((a, b) => a.day.localeCompare(b.day))
      .map(d => ({
        ...d,
        dayLabel: new Date(`${d.day}T00:00:00`).toLocaleDateString(this.i18n.locale(), {
          dateStyle: 'long',
        }),
      })),
  );

  protected add(): void {
    this.days.update(list => [
      ...list.filter(d => d.day !== this.newDay()),
      { day: this.newDay(), description: this.newDescription().trim() },
    ]);
    this.newDay.set('');
    this.newDescription.set('');
  }

  protected remove(day: string): void {
    this.days.update(list => list.filter(d => d.day !== day));
  }

  protected save(): void {
    const scope = this.scope();
    this.flow.ask({
      title: this.i18n.t('privacy.calendar.save'),
      message: this.i18n.t('privacy.calendar.saveMessage'),
      successKey: 'privacy.calendar.saved',
      run: confirmation => this.api.saveCalendar(scope, this.days(), confirmation),
      done: () => this.calendar.reload(),
    });
  }
}
