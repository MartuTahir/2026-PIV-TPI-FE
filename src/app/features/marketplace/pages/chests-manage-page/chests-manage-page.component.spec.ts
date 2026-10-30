import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { Observable, Subject } from 'rxjs';
import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { ToastService } from '../../../../core/services/toast.service';
import { courseMarketContextDouble } from '../../../../testing/course-market-context.testing';
import { ChestManageService } from '../../data-access/chest-manage.service';
import { ChestPageResponse } from '../../data-access/chest.models';
import { ChestsManagePageComponent } from './chests-manage-page.component';

const MOCK_PAGE: ChestPageResponse = {
  content: [
    {
      chestId: 1,
      courseId: 'C1',
      name: 'Cofre Novato',
      coinPrice: 100,
      status: 'PUBLISHED',
      showProbabilities: true,
      rarityWeights: { common: 60, rare: 25, epic: 12, legendary: 3 },
      prizes: [
        {
          prizeId: 10,
          rewardKind: 'ITEM',
          position: 0,
          rarity: 'COMMON',
          suggestedRarity: 'COMMON',
          probability: 100,
          sourceOfferId: 1,
          itemValue: 50,
          itemType: 'SHIELD',
          name: 'Escudo',
        },
      ],
      warnings: [],
      createdAt: '',
      updatedAt: '',
      version: 1,
    },
    {
      chestId: 2,
      courseId: 'C1',
      name: 'Cofre Maestro',
      coinPrice: 500,
      status: 'DRAFT',
      showProbabilities: true,
      rarityWeights: { common: 60, rare: 25, epic: 12, legendary: 3 },
      prizes: [],
      warnings: [],
      createdAt: '',
      updatedAt: '',
      version: 1,
    },
  ],
  page: {
    size: 6,
    totalElements: 2,
    totalPages: 1,
    number: 0,
  },
};

describe('ChestsManagePageComponent', () => {
  let fixture: ComponentFixture<ChestsManagePageComponent>;
  let mockChestsResource: {
    value: ReturnType<typeof signal<ChestPageResponse | undefined>>;
    isLoading: ReturnType<typeof signal<boolean>>;
    error: ReturnType<typeof signal<unknown>>;
    reload: () => void;
  };

  beforeEach(async () => {
    mockChestsResource = {
      value: signal(MOCK_PAGE),
      isLoading: signal(false),
      error: signal(null),
      reload: vi.fn(),
    };

    const mockChestService = {
      chests: vi.fn(() => mockChestsResource),
    };

    const mockPermissions = {
      can: vi.fn((perm: string) => perm === 'manageCourseCatalog'),
    };

    await TestBed.configureTestingModule({
      imports: [ChestsManagePageComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        { provide: ChestManageService, useValue: mockChestService },
        courseMarketContextDouble(signal(false), {
          name: signal('Curso de Prueba'),
        }),
        { provide: PermissionsService, useValue: mockPermissions },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ChestsManagePageComponent);
    fixture.componentRef.setInput('courseId', 'C1');
    fixture.detectChanges();
  });

  afterEach(() => TestBed.resetTestingModule());

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;

  it('renders the chests cards by default', () => {
    expect(host().textContent).toContain('Cofre Novato');
    expect(host().textContent).toContain('Cofre Maestro');
    expect(host().textContent).toContain('2 cofres');
  });

  it('keeps every server result and pagination available without a page-local search', () => {
    mockChestsResource.value.set({
      ...MOCK_PAGE,
      page: { size: 6, totalElements: 8, totalPages: 2, number: 0 },
    });
    fixture.detectChanges();

    expect(host().textContent).toContain('Cofre Novato');
    expect(host().textContent).toContain('Cofre Maestro');
    expect(host().textContent).toContain('8 cofres');
    expect(host().querySelector('generic-search-field')).toBeNull();
    expect(host().querySelector('generic-pagination')).toBeTruthy();
  });

  it('shows empty state when no chests match filter', () => {
    fixture.componentInstance.selectedStatus.set('DEACTIVATED');
    mockChestsResource.value.set({
      content: [],
      page: { size: 6, totalElements: 0, totalPages: 0, number: 0 },
    });
    fixture.detectChanges();

    expect(host().textContent).toContain('No se encontraron cofres');
  });

  it('shows empty state when course has no chests', () => {
    mockChestsResource.value.set({
      content: [],
      page: { size: 6, totalElements: 0, totalPages: 0, number: 0 },
    });
    fixture.detectChanges();

    expect(host().textContent).toContain('No hay cofres creados');
    expect(host().textContent).toContain('Crear primer cofre');
  });
});

describe('ChestsManagePageComponent status actions (Taiga #14150)', () => {
  let fixture: ComponentFixture<ChestsManagePageComponent>;
  let resource: {
    value: ReturnType<typeof signal<ChestPageResponse | undefined>>;
    isLoading: ReturnType<typeof signal<boolean>>;
    error: ReturnType<typeof signal<unknown>>;
    reload: ReturnType<typeof vi.fn>;
  };
  let calls: string[];
  let reply: Subject<unknown>;
  let toast: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };
  const closed = signal(false);
  const readOnly = signal(false);

  const DEACTIVATED_CHEST = {
    ...MOCK_PAGE.content[0],
    chestId: 3,
    name: 'Cofre Dormido',
    status: 'DEACTIVATED' as const,
  };

  beforeEach(async () => {
    closed.set(false);
    readOnly.set(false);
    calls = [];
    reply = new Subject();
    resource = {
      value: signal<ChestPageResponse | undefined>({
        ...MOCK_PAGE,
        content: [...MOCK_PAGE.content, DEACTIVATED_CHEST],
        page: { ...MOCK_PAGE.page, totalElements: 3 },
      }),
      isLoading: signal(false),
      error: signal<unknown>(null),
      reload: vi.fn(),
    };
    const command =
      (name: string) =>
      (courseId: string, chestId: number): Observable<unknown> => {
        calls.push(`${name} ${courseId} ${chestId}`);
        return reply;
      };
    toast = { success: vi.fn(), error: vi.fn() };

    await TestBed.configureTestingModule({
      imports: [ChestsManagePageComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        {
          provide: ChestManageService,
          useValue: {
            chests: vi.fn(() => resource),
            publish: command('publish'),
            deactivate: command('deactivate'),
            delete: command('delete'),
          },
        },
        courseMarketContextDouble(closed, { readOnly }),
        { provide: PermissionsService, useValue: { can: vi.fn(() => true) } },
        { provide: ToastService, useValue: toast },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ChestsManagePageComponent);
    fixture.componentRef.setInput('courseId', 'C1');
    fixture.detectChanges();
  });

  afterEach(() => TestBed.resetTestingModule());

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const page = (): ChestsManagePageComponent => fixture.componentInstance;
  const cardOf = (name: string): HTMLElement => {
    const card = Array.from(host().querySelectorAll<HTMLElement>('app-chest-manage-card')).find(c =>
      c.textContent?.includes(name),
    );
    if (!card) throw new Error(`No card for ${name}`);
    return card;
  };
  const button = (name: string, label: string): HTMLButtonElement | undefined =>
    Array.from(cardOf(name).querySelectorAll<HTMLButtonElement>('button')).find(
      b => b.textContent?.trim() === label,
    );
  const commandButtons = (): HTMLButtonElement[] =>
    Array.from(host().querySelectorAll<HTMLButtonElement>('.chests-grid button'));
  const conflict = (status: number, slug: string, code: string): HttpErrorResponse =>
    new HttpErrorResponse({
      status,
      error: { type: `https://tpi.utn.frc/errors/${slug}`, code, detail: 'Texto del backend' },
    });

  it('publishes a draft from its card after confirming, with a success toast (BDD 1)', () => {
    button('Cofre Maestro', 'Publicar')?.click();
    fixture.detectChanges();
    expect(page().publishModalOpen()).toBe(true);
    expect(calls).toEqual([]);

    page().confirmPublish();
    fixture.detectChanges();
    expect(calls).toEqual(['publish C1 2']);
    expect(page().publishModalOpen()).toBe(false);

    reply.next({});
    reply.complete();
    fixture.detectChanges();
    expect(toast.success).toHaveBeenCalledWith('Publicaste «Cofre Maestro».');
    expect(resource.reload).toHaveBeenCalled();
  });

  it('sends nothing when the publish dialog is dismissed', () => {
    button('Cofre Maestro', 'Publicar')?.click();
    page().dismissDialog();
    fixture.detectChanges();
    expect(page().publishModalOpen()).toBe(false);
    expect(page().pendingChest()).toBeNull();
    expect(calls).toEqual([]);
  });

  it('asks before discarding a draft and calls DELETE', () => {
    button('Cofre Maestro', 'Descartar borrador')?.click();
    fixture.detectChanges();
    expect(page().discardModalOpen()).toBe(true);

    page().confirmDiscard();
    reply.next(undefined);
    reply.complete();
    expect(calls).toEqual(['delete C1 2']);
    expect(toast.success).toHaveBeenCalledWith('Descartaste el borrador «Cofre Maestro».');
  });

  it('deactivates and reactivates without a dialog (CA2), reactivating through publish', () => {
    button('Cofre Novato', 'Desactivar')?.click();
    expect(page().publishModalOpen() || page().discardModalOpen()).toBe(false);
    expect(calls).toEqual(['deactivate C1 1']);
    reply.next({});
    reply.complete();
    expect(toast.success).toHaveBeenCalledWith(
      'Desactivaste «Cofre Novato»: ya no se puede comprar.',
    );

    reply = new Subject();
    fixture.detectChanges();
    button('Cofre Dormido', 'Reactivar')?.click();
    expect(calls).toEqual(['deactivate C1 1', 'publish C1 3']);
  });

  it('disables every command of the list while one runs and shows its busy text', () => {
    button('Cofre Novato', 'Desactivar')?.click();
    fixture.detectChanges();

    expect(button('Cofre Novato', 'Desactivando…')).toBeTruthy();
    expect(commandButtons().every(b => b.disabled)).toBe(true);
    expect(button('Cofre Maestro', 'Publicar')).toBeTruthy();

    button('Cofre Dormido', 'Reactivar')?.click();
    page().reactivate(DEACTIVATED_CHEST);
    expect(calls).toEqual(['deactivate C1 1']);

    reply.error(new HttpErrorResponse({ status: 500 }));
    fixture.detectChanges();
    expect(commandButtons().every(b => !b.disabled)).toBe(true);
    expect(button('Cofre Novato', 'Desactivar')).toBeTruthy();
  });

  it('sends one request when Publicar is confirmed twice', () => {
    button('Cofre Maestro', 'Publicar')?.click();
    page().confirmPublish();
    page().confirmPublish();
    page().openPublishModal(MOCK_PAGE.content[1]);
    expect(calls).toEqual(['publish C1 2']);
    expect(page().publishModalOpen()).toBe(false);
  });

  it('toasts a state conflict in its own words and reads the list again', () => {
    button('Cofre Maestro', 'Publicar')?.click();
    page().confirmPublish();
    reply.error(conflict(409, 'chest-state-conflict', 'MARKET_CHEST_STATE_CONFLICT'));

    expect(toast.error).toHaveBeenCalledWith(
      'El estado actual del cofre no permite realizar esta acción.',
    );
    expect(resource.reload).toHaveBeenCalled();
  });

  it('explains a chest that cannot be drawn without the backend text', () => {
    button('Cofre Maestro', 'Publicar')?.click();
    page().confirmPublish();
    reply.error(conflict(400, 'chest-invalid-parameters', 'VALIDATION_ERROR'));

    const message = toast.error.mock.calls[0][0] as string;
    expect(message).toContain('al menos un premio');
    expect(message).not.toContain('Texto del backend');
    expect(resource.reload).not.toHaveBeenCalled();
  });

  it('keeps the list as it is on a server failure', () => {
    button('Cofre Novato', 'Desactivar')?.click();
    reply.error(new HttpErrorResponse({ status: 503 }));
    expect(toast.error).toHaveBeenCalledWith(
      'No se pudo desactivar el cofre. Probá de nuevo en unos segundos.',
    );
    expect(resource.reload).not.toHaveBeenCalled();
  });

  it('only offers the detail on a closed course', () => {
    closed.set(true);
    fixture.detectChanges();
    expect(commandButtons()).toEqual([]);
    expect(host().textContent).not.toContain('Nuevo cofre');
    page().deactivate(MOCK_PAGE.content[0]);
    expect(calls).toEqual([]);
  });

  it('only offers the detail to a read-only professor', () => {
    readOnly.set(true);
    fixture.detectChanges();
    expect(commandButtons()).toEqual([]);
    page().openPublishModal(MOCK_PAGE.content[1]);
    expect(page().publishModalOpen()).toBe(false);
  });

  it('moves back to the last page when an action empties the current one', () => {
    page().page.set(1);
    resource.value.set({
      content: [],
      page: { size: 6, totalElements: 6, totalPages: 1, number: 1 },
    });
    fixture.detectChanges();
    expect(page().page()).toBe(0);
  });
});
