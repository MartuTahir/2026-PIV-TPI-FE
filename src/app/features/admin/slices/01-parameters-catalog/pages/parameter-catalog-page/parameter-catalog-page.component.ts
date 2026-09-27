import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericIcon,
  GenericSpinner,
} from '@2026-p4-fe/ui';
import { ParametersService } from '../../data-access/parameters.service';
import { EXTERNAL_PARAMETERS, GlobalParameter } from '../../data-access/global-parameter.model';
import { AuthService } from '../../../../../../core/auth/auth.service';
import { ParameterEditModalComponent } from '../../../02-parameter-mutation/ui/parameter-edit-modal/parameter-edit-modal.component';

@Component({
  selector: 'app-parameter-catalog-page',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    GenericCard,
    GenericButton,
    GenericBadge,
    GenericCallout,
    GenericIcon,
    GenericSpinner,
    ParameterEditModalComponent,
  ],
  templateUrl: './parameter-catalog-page.component.html',
  styleUrl: './parameter-catalog-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ParameterCatalogPageComponent implements OnInit {
  private readonly parametersService = inject(ParametersService);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  readonly apiParameters = signal<GlobalParameter[]>([]);
  readonly loading = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);

  readonly searchQuery = signal<string>('');
  readonly selectedTab = signal<string>('ALL');

  readonly selectedParamForEdit = signal<GlobalParameter | null>(null);
  readonly isEditModalOpen = signal<boolean>(false);

  readonly isReadOnly = computed(() => {
    const role = this.authService.roles() as string | undefined;
    return role?.toLowerCase() !== 'admin';
  });

  readonly allParameters = computed<GlobalParameter[]>(() => {
    const apiList = this.apiParameters();
    // Combinar los parámetros del backend (14 confirmados + 4 candidatos) con los 6 externos
    const externalList = EXTERNAL_PARAMETERS;
    const combined = [...apiList];

    for (const ext of externalList) {
      if (!combined.some(p => p.key === ext.key)) {
        combined.push(ext);
      }
    }

    // Ordenar naturalmente por clave (PAR-01..PAR-24)
    return combined.sort((a, b) => {
      const numA = parseInt(a.key.replace(/\D/g, ''), 10) || 0;
      const numB = parseInt(b.key.replace(/\D/g, ''), 10) || 0;
      return numA - numB;
    });
  });

  readonly filteredParameters = computed<GlobalParameter[]>(() => {
    const query = this.searchQuery().toLowerCase().trim();
    const tab = this.selectedTab();

    return this.allParameters().filter(param => {
      const matchesTab =
        tab === 'ALL' ||
        (tab === 'CONFIRMED' && param.status === 'CONFIRMED') ||
        (tab === 'CANDIDATE' && param.status === 'CANDIDATE') ||
        (tab === 'EXTERNAL' && (param.status === 'EXTERNAL' || param.status === 'SUSPENDED'));

      const matchesQuery =
        !query ||
        param.key.toLowerCase().includes(query) ||
        param.name.toLowerCase().includes(query) ||
        param.description.toLowerCase().includes(query);

      return matchesTab && matchesQuery;
    });
  });

  // KPIs para el Bento Grid
  readonly totalCount = computed(() => this.allParameters().length);
  readonly confirmedCount = computed(
    () => this.allParameters().filter(p => p.status === 'CONFIRMED').length,
  );
  readonly candidateCount = computed(
    () => this.allParameters().filter(p => p.status === 'CANDIDATE').length,
  );
  readonly externalCount = computed(
    () =>
      this.allParameters().filter(p => p.status === 'EXTERNAL' || p.status === 'SUSPENDED').length,
  );

  ngOnInit(): void {
    this.loadCatalog();
  }

  loadCatalog(): void {
    this.loading.set(true);
    this.errorMessage.set(null);

    this.parametersService.getParameters().subscribe({
      next: data => {
        this.loading.set(false);
        this.apiParameters.set(data);
      },
      error: (err: unknown) => {
        this.loading.set(false);
        const httpErr = err as { error?: { message?: string; error?: string } };
        const backendMessage =
          httpErr.error?.message ??
          httpErr.error?.error ??
          'Error al cargar los parámetros del backend';
        this.errorMessage.set(backendMessage);
      },
    });
  }

  openEditModal(param: GlobalParameter): void {
    if (this.isReadOnly() || param.status === 'EXTERNAL' || param.status === 'SUSPENDED') {
      return;
    }
    this.selectedParamForEdit.set(param);
    this.isEditModalOpen.set(true);
  }

  onModalSaved(updatedParam: GlobalParameter): void {
    this.apiParameters.update(list =>
      list.map(p => (p.key === updatedParam.key ? updatedParam : p)),
    );
    this.isEditModalOpen.set(false);
  }

  onModalClosed(): void {
    this.isEditModalOpen.set(false);
  }

  viewHistory(key: string): void {
    void this.router.navigate([`/admin/parameters/${key}/history`]);
  }

  formatValue(value: unknown): string {
    if (value === null || value === undefined) {
      return '—';
    }
    if (typeof value === 'object') {
      return JSON.stringify(value);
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
