import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { StoreService } from '../../data-access/educa/store.service';
import { RoleSwitchComponent } from '../../ui/role-switch/role-switch.component';

import { GenericButton, GenericCard, GenericEmptyState } from '@2026-p4-fe/ui';

@Component({
  selector: 'app-teacher-home-page',
  standalone: true,
  imports: [RouterLink, RoleSwitchComponent, GenericButton, GenericCard, GenericEmptyState],
  template: `
    <div class="rm-page">
      <!-- Top bar with role and shortcuts -->
      <div class="rm-bar">
        <h2 class="rm-bar-title title-font">VISTA DEL PROFESOR</h2>
        <div class="rm-bar-actions">
          <generic-button routerLink="/roadmap/badges" variant="gold" size="sm">
            🏅 Insignias
          </generic-button>
          <app-role-switch />
        </div>
      </div>

      <!-- Main title -->
      <h1 class="rm-heading title-font">🎮 Educa — constructor de asignaturas</h1>
      <p class="rm-lead">
        Crea una asignatura y constrúyela por niveles, unidades, módulos y anexos.
      </p>

      <!-- Quick subject creation form -->
      <div class="rm-section">
        <generic-card>
          <div class="create-form">
            <input
              #n
              placeholder="Nombre (p. ej. Programación 1º)"
              class="create-input"
              (keydown.enter)="create(n.value, d.value); n.value = ''; d.value = ''"
            />
            <input
              #d
              placeholder="Descripción (opcional)"
              class="create-input"
              (keydown.enter)="create(n.value, d.value); n.value = ''; d.value = ''"
            />
            <generic-button
              size="sm"
              (click)="create(n.value, d.value); n.value = ''; d.value = ''"
            >
              + Nueva
            </generic-button>
          </div>
        </generic-card>
      </div>

      <!-- Subject list -->
      <div class="rm-list">
        @for (a of items(); track a.id) {
          <generic-card>
            <div class="subject-row">
              <div class="subject-info">
                <a [routerLink]="['/roadmap/teacher/build', a.id]" class="subject-name">
                  {{ a.name }}
                </a>
                <p class="subject-desc">
                  {{ a.description || 'Sin descripción' }} · {{ a.sections.length }} unidades
                </p>
              </div>

              <div class="rm-bar-actions">
                <generic-button size="sm" [routerLink]="['/roadmap/teacher/build', a.id]">
                  🧩 Editar Curso
                </generic-button>
                <generic-button
                  size="sm"
                  variant="green"
                  [routerLink]="['/roadmap/teacher/map', a.id]"
                >
                  🗺️ Mapa
                </generic-button>
                <generic-button
                  size="sm"
                  variant="magenta"
                  aria-label="Eliminar {{ a.name }}"
                  (click)="del(a.id)"
                >
                  Eliminar
                </generic-button>
              </div>
            </div>
          </generic-card>
        } @empty {
          <generic-empty-state
            title="Aún no hay asignaturas"
            description="Crea la primera arriba 👆"
          />
        }
      </div>
    </div>
  `,
  styles: `
    .rm-section {
      margin-top: 1.5rem;
    }
    .create-form {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      align-items: stretch;
    }
    .create-input {
      flex: 1;
      padding: 0.375rem 0.625rem;
      border-radius: 0.25rem;
      font-size: 0.875rem;
    }
    .subject-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
    }
    .subject-info {
      flex: 1;
      min-width: 0;
    }
    .subject-name {
      display: block;
      overflow: hidden;
      font-size: 1.125rem;
      font-weight: 700;
      color: var(--accent-primary);
      white-space: nowrap;
      text-overflow: ellipsis;
    }
    .subject-name:hover {
      text-decoration: underline;
    }
    .subject-desc {
      margin-top: 0.125rem;
      font-size: 0.75rem;
      opacity: 0.7;
    }
    @media (min-width: 640px) {
      .create-form {
        flex-direction: row;
      }
    }
  `,
})
export class TeacherHomePageComponent {
  private store = inject(StoreService);
  private router = inject(Router);
  readonly items = signal(this.store.listAll());

  create(name: string, description: string): void {
    if (!name.trim()) return;
    const a = this.store.create(name, description);
    this.items.set(this.store.listAll());
    void this.router.navigate(['/roadmap/teacher/build', a.id]);
  }

  del(id: string): void {
    this.store.delete(id);
    this.items.set(this.store.listAll());
  }
}
