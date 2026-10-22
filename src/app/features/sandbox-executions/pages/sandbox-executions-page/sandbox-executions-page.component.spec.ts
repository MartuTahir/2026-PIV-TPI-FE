import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';

import { NEVER, Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GenericPagination } from '@2026-p4-fe/ui';

import {
  mockOverlayLayout,
  settle,
} from '../../../../core/a11y/testing/overlay-focus-test-helpers';
import { SystemSettingsService } from '../../../../core/config/system-settings';
import { createSystemSettingsStub } from '../../../../core/config/system-settings/system-settings.testing';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ToastService } from '../../../../core/services/toast.service';
import { SearchableSelectComponent } from '../../../../shared/ui/searchable-select/searchable-select.component';
import { ChallengesService } from '../../../challenges/data-access/challenges.service';
import { ChallengeTestsScopeService } from '../../data-access/challenge-tests-scope.service';
import {
  IN_MEMORY_LATENCY_MS,
  InMemorySandboxExecutionsAdapter,
} from '../../data-access/in-memory-sandbox-executions.adapter';
import {
  SandboxExecutionError,
  SandboxExecutionsPort,
} from '../../data-access/sandbox-executions.port';
import { ExecutionFiltersComponent } from '../../ui/execution-filters/execution-filters.component';
import { SandboxExecutionsPageComponent } from './sandbox-executions-page.component';

const CHALLENGES = {
  content: [
    { id: 'c-1', title: 'Carrito de compras', type: 'PRACTICAL' },
    { id: 'c-2', title: 'Biblioteca', type: 'PRACTICAL' },
  ],
  page: 0,
  size: 100,
  totalElements: 2,
  totalPages: 1,
};

describe('SandboxExecutionsPageComponent', () => {
  let fixture: ComponentFixture<SandboxExecutionsPageComponent>;
  let element: HTMLElement;
  let port: InMemorySandboxExecutionsAdapter;
  let challenges: { getOwnChallenges: ReturnType<typeof vi.fn> };
  let scopes: { scopeOf: ReturnType<typeof vi.fn> };
  let toast: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };

  async function open(): Promise<void> {
    fixture = TestBed.createComponent(SandboxExecutionsPageComponent);
    element = fixture.nativeElement as HTMLElement;
    await settle(fixture);
  }

  async function pickChallenge(id = 'c-1'): Promise<void> {
    (
      fixture.debugElement.query(By.directive(SearchableSelectComponent))
        .componentInstance as SearchableSelectComponent
    ).valueChange.emit(id);
    await settle(fixture);
    await settle(fixture);
  }

  function filters(): ExecutionFiltersComponent {
    return fixture.debugElement.query(By.directive(ExecutionFiltersComponent))
      .componentInstance as ExecutionFiltersComponent;
  }

  function buttonLabelled(label: string, scope: ParentNode = element): HTMLButtonElement {
    const button = Array.from(scope.querySelectorAll<HTMLButtonElement>('button')).find(
      candidate => candidate.textContent?.trim() === label,
    );
    if (!button) throw new Error(`No "${label}" button`);
    return button;
  }

  function regradeButtons(): HTMLButtonElement[] {
    return Array.from(element.querySelectorAll<HTMLButtonElement>('tbody button')).filter(button =>
      button.textContent?.includes('Volver a corregir'),
    );
  }

  function dialog(): HTMLElement | null {
    return element.querySelector('generic-confirm-modal [role="alertdialog"]');
  }

  beforeEach(() => {
    mockOverlayLayout();
    challenges = { getOwnChallenges: vi.fn(() => of(CHALLENGES)) };
    scopes = { scopeOf: vi.fn(() => of({ testsRepo: 'owner/repo', testsPath: 'tests' })) };
    toast = { success: vi.fn(), error: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        InMemorySandboxExecutionsAdapter,
        { provide: IN_MEMORY_LATENCY_MS, useValue: 0 },
        { provide: SandboxExecutionsPort, useExisting: InMemorySandboxExecutionsAdapter },
        { provide: ChallengesService, useValue: challenges },
        { provide: ChallengeTestsScopeService, useValue: scopes },
        { provide: ToastService, useValue: toast },
        { provide: SystemSettingsService, useValue: createSystemSettingsStub() },
      ],
    });
    port = TestBed.inject(InMemorySandboxExecutionsAdapter);
  });

  afterEach(() => vi.restoreAllMocks());

  describe('structure', () => {
    it('has a single level-one heading and says the data is sample data', async () => {
      await open();

      expect(element.querySelectorAll('[role="heading"][aria-level="1"]')).toHaveLength(1);
      expect(element.querySelector('[role="heading"][aria-level="1"]')?.textContent).toContain(
        'Ejecuciones del Sandbox',
      );
      expect(element.textContent).toContain('Datos de ejemplo');
    });

    it('does not say the data is sample data when the adapter is the real one', async () => {
      Object.defineProperty(port, 'isSimulated', { value: false });

      await open();

      expect(element.textContent).not.toContain('Datos de ejemplo');
    });
  });

  describe('challenges', () => {
    it('asks for the practical challenges of the teacher and offers them in the picker', async () => {
      await open();

      expect(challenges.getOwnChallenges).toHaveBeenCalledWith({ type: 'PRACTICAL', size: 100 });
      const picker = fixture.debugElement.query(By.directive(SearchableSelectComponent))
        .componentInstance as SearchableSelectComponent;
      expect(picker.options()).toEqual([
        { value: 'c-1', label: 'Carrito de compras' },
        { value: 'c-2', label: 'Biblioteca' },
      ]);
    });

    it('asks to pick a challenge before listing anything', async () => {
      const list = vi.spyOn(port, 'list');

      await open();

      expect(element.textContent).toContain('Elegí un desafío');
      expect(list).not.toHaveBeenCalled();
    });

    it('explains that the list of challenges could not be loaded and lets the teacher retry', async () => {
      challenges.getOwnChallenges.mockReturnValueOnce(throwError(() => new Error('boom')));
      await open();

      expect(element.textContent).toContain('No pudimos cargar tus desafíos');
      buttonLabelled('Reintentar').click();
      await settle(fixture);

      expect(challenges.getOwnChallenges).toHaveBeenCalledTimes(2);
      expect(element.textContent).not.toContain('No pudimos cargar tus desafíos');
    });
  });

  describe('table', () => {
    it('lists the first page of the executions of the picked challenge', async () => {
      const list = vi.spyOn(port, 'list');
      await open();

      await pickChallenge('c-1');

      expect(list).toHaveBeenCalledWith({ challengeId: 'c-1', page: 0, pageSize: 10 });
      expect(element.querySelectorAll('tbody tr')).toHaveLength(10);
      expect(element.textContent).toContain('Carrito de compras');
    });

    it('shows skeleton rows, marks the results busy and says it is loading', async () => {
      vi.spyOn(port, 'list').mockReturnValue(NEVER);
      await open();

      // A request that never answers keeps the app unstable, so `settle` would wait forever.
      (
        fixture.debugElement.query(By.directive(SearchableSelectComponent))
          .componentInstance as SearchableSelectComponent
      ).valueChange.emit('c-1');
      fixture.detectChanges();
      await new Promise(resolve => setTimeout(resolve));
      fixture.detectChanges();

      expect(element.querySelector('.results[aria-busy="true"]')).not.toBeNull();
      expect(element.querySelectorAll('generic-skeleton').length).toBeGreaterThanOrEqual(10);
      expect(element.querySelector('.results [role="status"]')?.textContent).toContain(
        'Cargando ejecuciones…',
      );
    });

    it('says there are no executions yet when the challenge has none', async () => {
      vi.spyOn(port, 'list').mockReturnValue(
        of({ items: [], page: 0, size: 10, totalElements: 0, totalPages: 0 }),
      );
      await open();

      await pickChallenge();

      expect(element.textContent).toContain('Todavía no hay ejecuciones');
    });

    it('shows a region error with a retry that asks again', async () => {
      const list = vi
        .spyOn(port, 'list')
        .mockReturnValueOnce(throwError(() => new SandboxExecutionError('network')));
      await open();

      await pickChallenge();

      const alert = element.querySelector('[role="alert"]');
      expect(alert?.textContent).toContain('No pudimos cargar las ejecuciones');
      expect(alert?.textContent).toContain('No pudimos conectarnos con el servidor');
      buttonLabelled('Reintentar').click();
      await settle(fixture);
      await settle(fixture);

      expect(list).toHaveBeenCalledTimes(2);
      expect(element.querySelectorAll('tbody tr').length).toBeGreaterThan(0);
    });

    it('does not offer a retry for a refusal', async () => {
      vi.spyOn(port, 'list').mockReturnValue(
        throwError(() => new SandboxExecutionError('forbidden')),
      );
      await open();

      await pickChallenge();

      expect(element.querySelector('[role="alert"]')?.textContent).toContain(
        'No tenés permiso para ver las ejecuciones de este desafío.',
      );
      expect(element.querySelector('[role="alert"] button')).toBeNull();
    });
  });

  describe('filters and pagination', () => {
    it('moves the focus to the results heading when only the page changes', async () => {
      await open();
      await pickChallenge();
      expect(document.activeElement).not.toBe(
        element.querySelector('generic-title[tabindex="-1"]'),
      );

      (
        fixture.debugElement.query(By.directive(GenericPagination))
          .componentInstance as GenericPagination
      ).go(1);
      await settle(fixture);
      await settle(fixture);
      await settle(fixture);

      expect(document.activeElement).toBe(element.querySelector('generic-title[tabindex="-1"]'));
    });

    it('shows the pager when there is more than one page and asks for the next one', async () => {
      const list = vi.spyOn(port, 'list');
      await open();
      await pickChallenge();

      const pager = fixture.debugElement.query(By.directive(GenericPagination))
        .componentInstance as GenericPagination;
      pager.go(1);
      await settle(fixture);
      await settle(fixture);

      expect(list).toHaveBeenLastCalledWith({ challengeId: 'c-1', page: 1, pageSize: 10 });
    });

    it('goes back to the first page when a filter changes', async () => {
      const list = vi.spyOn(port, 'list');
      await open();
      await pickChallenge();
      (
        fixture.debugElement.query(By.directive(GenericPagination))
          .componentInstance as GenericPagination
      ).go(1);
      await settle(fixture);

      filters().statusChange.emit('TIMEOUT');
      await settle(fixture);
      await settle(fixture);

      expect(list).toHaveBeenLastCalledWith({
        challengeId: 'c-1',
        status: 'TIMEOUT',
        page: 0,
        pageSize: 10,
      });
    });

    it('does not ask for a range that ends before it starts', async () => {
      const list = vi.spyOn(port, 'list');
      await open();
      await pickChallenge();
      list.mockClear();

      filters().fromChange.emit('2026-10-20');
      filters().toChange.emit('2026-10-01');
      await settle(fixture);

      expect(list).not.toHaveBeenCalled();
    });

    it('tells filtered-out results apart from an empty challenge and offers to clear them', async () => {
      await open();
      await pickChallenge();
      vi.spyOn(port, 'list').mockReturnValue(
        of({ items: [], page: 0, size: 10, totalElements: 0, totalPages: 0 }),
      );

      filters().statusChange.emit('MEMORY_LIMIT');
      await settle(fixture);
      await settle(fixture);

      expect(element.textContent).toContain('No hay resultados con estos filtros');
      expect(element.textContent).not.toContain('Todavía no hay ejecuciones');
      buttonLabelled('Limpiar filtros').click();
      await settle(fixture);

      expect(filters().status()).toBe('');
    });
  });

  describe('summary', () => {
    it('shows the graded submissions of the picked challenge', async () => {
      await open();

      await pickChallenge();

      expect(scopes.scopeOf).toHaveBeenCalledWith('c-1');
      expect(element.textContent).toContain('Entregas corregidas');
      expect(element.textContent).toContain('72 %');
    });

    it('explains a challenge without a tests repository without breaking the table', async () => {
      scopes.scopeOf.mockReturnValue(of(null));
      await open();

      await pickChallenge();

      expect(element.textContent).toContain('todavía no tiene un repositorio de pruebas');
      expect(element.querySelectorAll('tbody tr').length).toBeGreaterThan(0);
    });

    it('keeps the table when the summary fails', async () => {
      vi.spyOn(port, 'statistics').mockReturnValue(
        throwError(() => new SandboxExecutionError('unknown')),
      );
      await open();

      await pickChallenge();

      expect(element.textContent).toContain('No pudimos cargar el resumen');
      expect(element.querySelectorAll('tbody tr').length).toBeGreaterThan(0);
    });
  });

  describe('grade again', () => {
    async function openConfirmation(index = 0): Promise<HTMLButtonElement> {
      const trigger = regradeButtons()[index];
      trigger.focus();
      trigger.click();
      await settle(fixture);
      return trigger;
    }

    it('asks for confirmation before doing anything', async () => {
      const regrade = vi.spyOn(port, 'regrade');
      await open();
      await pickChallenge();

      await openConfirmation();

      expect(dialog()).not.toBeNull();
      expect(dialog()?.textContent).toContain('¿Volver a corregir esta entrega?');
      expect(dialog()?.textContent).toContain('No consume un intento del alumno');
      expect(regrade).not.toHaveBeenCalled();
    });

    it('tells the teacher in the confirmation that an old correction may not change the grade', async () => {
      await open();
      await pickChallenge();

      await openConfirmation();

      expect(dialog()?.textContent).toContain('Pasó más de una hora');
      expect(dialog()?.textContent).toContain('No consume un intento del alumno');
    });

    it('sends the regrade with an idempotency key, announces it and refreshes the table', async () => {
      const regrade = vi.spyOn(port, 'regrade');
      const list = vi.spyOn(port, 'list');
      await open();
      await pickChallenge();
      const before = list.mock.calls.length;
      const buttonsBefore = regradeButtons().length;

      await openConfirmation();
      buttonLabelled('Volver a corregir', dialog()!).click();
      await settle(fixture);
      await settle(fixture);

      expect(regrade).toHaveBeenCalledTimes(1);
      const [executionId, key] = regrade.mock.calls[0];
      expect(executionId).toMatch(/^exec-/);
      expect(key.length).toBeGreaterThan(0);
      expect(toast.success).toHaveBeenCalledTimes(1);
      expect(String(toast.success.mock.calls[0][0])).toContain('volvió a la cola');
      expect(list.mock.calls.length).toBe(before + 1);
      expect(regradeButtons().length).toBe(buttonsBefore - 1);
    });

    it('moves the focus to the results heading once the row that had the button is gone', async () => {
      await open();
      await pickChallenge();

      await openConfirmation();
      buttonLabelled('Volver a corregir', dialog()!).click();
      await settle(fixture);
      await settle(fixture);
      await settle(fixture);

      const heading = element.querySelector('generic-title[tabindex="-1"]');
      expect(heading).not.toBeNull();
      expect(document.activeElement).toBe(heading);
    });

    it('gives the focus back to the button that opened the confirmation when it is cancelled', async () => {
      const regrade = vi.spyOn(port, 'regrade');
      await open();
      await pickChallenge();

      const trigger = await openConfirmation();
      buttonLabelled('Cancelar', dialog()!).click();
      await settle(fixture);

      expect(regrade).not.toHaveBeenCalled();
      expect(document.activeElement).toBe(trigger);
    });

    it('does not open another confirmation while a regrade is running', async () => {
      const pending = new Subject<{ executionId: string; status: 'QUEUED' }>();
      vi.spyOn(port, 'regrade').mockReturnValue(pending);
      await open();
      await pickChallenge();

      await openConfirmation(0);
      buttonLabelled('Volver a corregir', dialog()!).click();
      await settle(fixture);

      const running = Array.from(element.querySelectorAll<HTMLButtonElement>('tbody button')).find(
        button => button.textContent?.includes('Corrigiendo…'),
      );
      expect(running?.disabled).toBe(true);
      expect(regradeButtons()).toHaveLength(1);
      regradeButtons()[0].click();
      await settle(fixture);

      expect(dialog()).toBeNull();
    });

    it('tells how long to wait when the queue is full', async () => {
      vi.spyOn(port, 'regrade').mockReturnValue(
        throwError(() => new SandboxExecutionError('queueFull', 45)),
      );
      await open();
      await pickChallenge();

      const trigger = await openConfirmation();
      buttonLabelled('Volver a corregir', dialog()!).click();
      await settle(fixture);
      await settle(fixture);

      expect(toast.error).toHaveBeenCalledWith(
        'La cola de corrección está llena. Probá de nuevo en 45 segundos.',
      );
      expect(toast.success).not.toHaveBeenCalled();
      expect(document.activeElement).toBe(trigger);
    });

    it('says so when the queue is full and the server gave no time', async () => {
      vi.spyOn(port, 'regrade').mockReturnValue(
        throwError(() => new SandboxExecutionError('queueFull')),
      );
      await open();
      await pickChallenge();

      await openConfirmation();
      buttonLabelled('Volver a corregir', dialog()!).click();
      await settle(fixture);
      await settle(fixture);

      expect(toast.error).toHaveBeenCalledWith(
        'La cola de corrección está llena. Probá de nuevo en unos minutos.',
      );
    });

    it('explains an execution that cannot be graded again and refreshes the table', async () => {
      vi.spyOn(port, 'regrade').mockReturnValue(
        throwError(() => new SandboxExecutionError('notRegradable')),
      );
      const list = vi.spyOn(port, 'list');
      await open();
      await pickChallenge();
      const before = list.mock.calls.length;

      await openConfirmation();
      buttonLabelled('Volver a corregir', dialog()!).click();
      await settle(fixture);
      await settle(fixture);

      expect(toast.error).toHaveBeenCalledWith(
        'Esa ejecución ya no está en error del sistema, así que no se puede volver a corregir. Actualizamos la tabla.',
      );
      expect(list.mock.calls.length).toBe(before + 1);
    });

    it('explains a refusal and a connection failure in their own words', async () => {
      const regrade = vi
        .spyOn(port, 'regrade')
        .mockReturnValueOnce(throwError(() => new SandboxExecutionError('forbidden')))
        .mockReturnValueOnce(throwError(() => new SandboxExecutionError('network')));
      await open();
      await pickChallenge();

      for (let attempt = 0; attempt < 2; attempt++) {
        await openConfirmation();
        buttonLabelled('Volver a corregir', dialog()!).click();
        await settle(fixture);
        await settle(fixture);
      }

      expect(regrade).toHaveBeenCalledTimes(2);
      expect(toast.error.mock.calls.map(call => String(call[0]))).toEqual([
        'No tenés permiso para volver a corregir esta ejecución.',
        'No pudimos conectarnos con el servidor. Revisá tu conexión y probá de nuevo.',
      ]);
    });

    it('repeats the same key when the same action is tried again after a lost answer', async () => {
      const regrade = vi
        .spyOn(port, 'regrade')
        .mockReturnValueOnce(throwError(() => new SandboxExecutionError('network')));
      await open();
      await pickChallenge();

      await openConfirmation();
      buttonLabelled('Volver a corregir', dialog()!).click();
      await settle(fixture);
      await settle(fixture);
      const firstKey = regrade.mock.calls[0][1];
      regrade.mockRestore();
      const second = vi.spyOn(port, 'regrade');
      await openConfirmation();
      buttonLabelled('Volver a corregir', dialog()!).click();
      await settle(fixture);
      await settle(fixture);

      expect(second.mock.calls[0][1]).toBe(firstKey);
    });
  });
});
