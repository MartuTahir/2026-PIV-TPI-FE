import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { GenericButton, GenericSpinner } from '@2026-p4-fe/ui';
import { TPipe } from '../../../../core/i18n';
import { CourseAccountingService } from '../../../accounting/data-access/course-accounting.service';
import { AccountingApiService } from '../../../accounting/data-access/accounting-http/accounting-api.service';
import {
  equipmentRejectionKey,
  equipmentSaveErrorKey,
} from '../../../accounting/data-access/accounting-error';
import { EconomyInventoryComponent } from '../../../accounting/ui/economy-inventory/economy-inventory.component';

/** Uses the same accounting resource and suitcase as the course equipment page. */
@Component({
  selector: 'app-menu-equipment',
  imports: [TPipe, GenericButton, GenericSpinner, EconomyInventoryComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (!courseId()) {
      <p>{{ 'worldMenu.noCourse' | t }}</p>
    } @else if (accounting.isLoading()) {
      <generic-spinner [label]="'worldMenu.loading' | t" />
    } @else if (accounting.error()) {
      <p role="status">{{ 'worldMenu.loadError' | t }}</p>
      <generic-button size="sm" (click)="accounting.reload()">
        {{ 'worldMenu.retry' | t }}
      </generic-button>
    } @else if (accounting.value(); as course) {
      <app-economy-inventory
        [course]="course"
        [menuLayout]="true"
        [saving]="saving()"
        [saveError]="saveError()"
        (selectionChange)="save($event)"
      />
    }
  `,
})
export class MenuEquipmentComponent {
  readonly courseId = input('');
  protected readonly accounting = inject(CourseAccountingService).courseAccounting(
    () => this.courseId() || undefined,
  );
  private readonly api = inject(AccountingApiService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly saving = signal(false);
  protected readonly saveError = signal<string | null>(null);

  /** Apply only the server's accepted equipment and ignore replies for a previous course. */
  protected save(ids: string[]): void {
    const course = this.courseId();
    if (!course || this.saving()) return;
    this.saving.set(true);
    this.saveError.set(null);
    this.api
      .replaceMyEquipment(course, ids)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: result => {
          this.saving.set(false);
          if (this.courseId() !== course) return;
          this.saveError.set(
            result.rejected.length ? equipmentRejectionKey(result.rejected) : null,
          );
          this.accounting.applyEquipped(result.equipped);
        },
        error: (error: unknown) => {
          this.saving.set(false);
          if (this.courseId() !== course) return;
          this.saveError.set(equipmentSaveErrorKey(error));
          this.accounting.reloadItems();
        },
      });
  }
}
