import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';

import { GenericCallout, GenericSpinner } from '@2026-p4-fe/ui';

import type {
  ExternalGroupView,
  TelegramBindCodeResponse,
  UpdateExternalGroupRequest,
} from '../../data-access/external-groups.model';
import { ExternalGroupsService } from '../../data-access/services/external-groups.service';
import { ExternalGroupLinksComponent } from '../external-group-links/external-group-links.component';
import { ExternalGroupsFormComponent } from '../external-groups-form/external-groups-form.component';

/**
 * Course external groups.
 * Students see join links. A docente who can configure also edits URLs and requests a bind code.
 */
@Component({
  selector: 'app-external-groups-panel',
  standalone: true,
  imports: [
    GenericCallout,
    GenericSpinner,
    ExternalGroupLinksComponent,
    ExternalGroupsFormComponent,
  ],
  template: `
    @if (courseId()) {
      <section class="panel" aria-label="Grupos externos">
        @if (groupsResource.isLoading()) {
          <generic-spinner label="Cargando grupos" />
        } @else if (groupsResource.error()) {
          <generic-callout tone="red" title="Grupos externos">
            <p>No se pudieron cargar los grupos del curso.</p>
          </generic-callout>
        } @else {
          <app-external-group-links
            [telegramUrl]="telegramJoinUrl()"
            [discordUrl]="discordJoinUrl()"
          />

          @if (canConfigure()) {
            <app-external-groups-form
              [saving]="saving()"
              [bind]="bindResult()"
              [initialTelegramUrl]="groupsResource.value()?.telegram_join_url ?? ''"
              [initialDiscordUrl]="groupsResource.value()?.discord_join_url ?? ''"
              (saved)="save($event)"
              (requestBindCode)="requestBindCode()"
            />
          }
        }

        @if (saveError(); as message) {
          <p class="panel__alert" role="alert">{{ message }}</p>
        }
      </section>
    }
  `,
  styles: `
    .panel {
      display: grid;
      gap: 1rem;
    }

    .panel__alert {
      margin: 0;
      color: var(--tpi-danger, #b42318);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ExternalGroupsPanelComponent {
  private readonly groupsApi = inject(ExternalGroupsService);

  readonly courseId = input('');
  readonly canConfigure = input(false);

  readonly groupsResource = this.groupsApi.watch(this.courseId);
  readonly saving = signal(false);
  readonly saveError = signal<string | null>(null);
  readonly bindResult = signal<TelegramBindCodeResponse | null>(null);
  readonly telegramJoinUrl = computed(() => joinUrl(this.groupsResource.value(), 'telegram'));
  readonly discordJoinUrl = computed(() => joinUrl(this.groupsResource.value(), 'discord'));

  save(update: UpdateExternalGroupRequest): void {
    const courseId = this.courseId();
    if (!courseId || this.saving()) {
      return;
    }
    this.saving.set(true);
    this.saveError.set(null);
    this.groupsApi.save(courseId, update).subscribe({
      next: () => {
        this.saving.set(false);
        this.groupsResource.reload();
      },
      error: () => {
        this.saving.set(false);
        this.saveError.set('No se pudieron guardar los grupos.');
      },
    });
  }

  requestBindCode(): void {
    const courseId = this.courseId();
    if (!courseId || this.saving()) {
      return;
    }
    this.saving.set(true);
    this.saveError.set(null);
    this.groupsApi.createBindCode(courseId).subscribe({
      next: result => {
        this.saving.set(false);
        this.bindResult.set(result);
      },
      error: () => {
        this.saving.set(false);
        this.saveError.set('No se pudo generar el bind-code.');
      },
    });
  }
}

function joinUrl(
  view: ExternalGroupView | undefined,
  network: 'telegram' | 'discord',
): string | null {
  if (!view) {
    return null;
  }
  if (network === 'telegram') {
    return view.telegram_ready && view.telegram_join_url ? view.telegram_join_url : null;
  }
  return view.discord_ready && view.discord_join_url ? view.discord_join_url : null;
}
