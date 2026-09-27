import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericIcon,
  GenericSpinner,
} from '@2026-p4-fe/ui';
import { ParameterHistoryService } from '../../data-access/parameter-history.service';
import { ParameterHistoryEntry } from '../../data-access/parameter-history.model';

@Component({
  selector: 'app-parameter-history-page',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    GenericCard,
    GenericButton,
    GenericBadge,
    GenericCallout,
    GenericIcon,
    GenericSpinner,
  ],
  templateUrl: './parameter-history-page.component.html',
  styleUrl: './parameter-history-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ParameterHistoryPageComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly historyService = inject(ParameterHistoryService);

  readonly paramKey = signal<string>('');
  readonly historyEntries = signal<ParameterHistoryEntry[]>([]);
  readonly loading = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);

  ngOnInit(): void {
    const key = this.route.snapshot.paramMap.get('key') ?? '';
    this.paramKey.set(key);
    if (key) {
      this.loadHistory(key);
    }
  }

  loadHistory(key: string): void {
    this.loading.set(true);
    this.errorMessage.set(null);

    this.historyService.getHistory(key).subscribe({
      next: data => {
        this.loading.set(false);
        this.historyEntries.set(data);
      },
      error: (err: unknown) => {
        this.loading.set(false);
        const httpErr = err as { error?: { message?: string; error?: string } };
        const backendMessage =
          httpErr.error?.message ??
          httpErr.error?.error ??
          'Error al cargar el historial del parámetro';
        this.errorMessage.set(backendMessage);
      },
    });
  }

  goBack(): void {
    void this.router.navigate(['/admin/parameters']);
  }

  formatValue(value: unknown): string {
    if (value === null || value === undefined) {
      return '—';
    }
    if (typeof value === 'object') {
      return JSON.stringify(value, null, 2);
    }
    if (typeof value === 'string') {
      return value;
    }
    if (typeof value === 'number' || typeof value === 'boolean') {
      return value.toString();
    }
    return JSON.stringify(value);
  }
}
