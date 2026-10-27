import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import { expect, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { ToastService } from '../../../../core/services/toast.service';
import { courseMarketContextDouble } from '../../../../testing/course-market-context.testing';
import { ChestManageService } from '../../data-access/chest-manage.service';
import { ChestResponse } from '../../data-access/chest.models';
import { ChestDetailManagePageComponent } from './chest-detail-manage-page.component';

const MOCK_CHEST_DRAFT: ChestResponse = {
  chestId: 55,
  courseId: 'C1',
  name: 'Cofre en Borrador',
  description: 'Descripción de prueba',
  coinPrice: 300,
  status: 'DRAFT',
  showProbabilities: true,
  rarityWeights: { common: 60, rare: 25, epic: 12, legendary: 3 },
  purchaseLimit: { maxPerStudent: 5, period: 'WEEK' },
  prizes: [
    {
      prizeId: 1,
      rewardKind: 'ITEM',
      position: 0,
      rarity: 'COMMON',
      suggestedRarity: 'COMMON',
      probability: 60,
      sourceOfferId: 10,
      itemValue: 50,
      itemType: 'SHIELD',
      name: 'Escudo Simple',
    },
    {
      prizeId: 2,
      rewardKind: 'ITEM',
      position: 1,
      rarity: 'RARE',
      suggestedRarity: 'RARE',
      probability: 40,
      sourceOfferId: 20,
      itemValue: 200,
      itemType: 'LIFE',
      name: 'Poción de Vida',
    },
  ],
  warnings: [],
  createdAt: '2026-10-26T10:00:00Z',
  updatedAt: '2026-10-26T10:00:00Z',
  version: 1,
};

describe('ChestDetailManagePageComponent', () => {
  let fixture: ComponentFixture<ChestDetailManagePageComponent>;
  let component: ChestDetailManagePageComponent;
  let chestService: {
    chest: ReturnType<typeof vi.fn>;
    publish: ReturnType<typeof vi.fn>;
    deactivate: ReturnType<typeof vi.fn>;
    delete: ReturnType<typeof vi.fn>;
  };
  let chestSignal: ReturnType<typeof signal<ChestResponse | undefined>>;
  let toast: { show: ReturnType<typeof vi.fn> };
  let router: Router;

  beforeEach(async () => {
    chestSignal = signal<ChestResponse | undefined>(MOCK_CHEST_DRAFT);

    chestService = {
      chest: vi.fn(() => ({
        value: chestSignal,
        isLoading: signal(false),
        error: signal(null),
        reload: vi.fn(),
      })),
      publish: vi.fn(() => of({ ...MOCK_CHEST_DRAFT, status: 'PUBLISHED' })),
      deactivate: vi.fn(() => of({ ...MOCK_CHEST_DRAFT, status: 'DEACTIVATED' })),
      delete: vi.fn(() => of(undefined)),
    };

    const permissions = {
      can: vi.fn(() => true),
    };

    toast = {
      show: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [ChestDetailManagePageComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        { provide: ChestManageService, useValue: chestService },
        courseMarketContextDouble(signal(false), {
          name: signal('Curso de Prueba'),
        }),
        { provide: PermissionsService, useValue: permissions },
        { provide: ToastService, useValue: toast },
      ],
    }).compileComponents();

    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);

    fixture = TestBed.createComponent(ChestDetailManagePageComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('courseId', 'C1');
    fixture.componentRef.setInput('chestId', '55');
    fixture.detectChanges();
  });

  afterEach(() => TestBed.resetTestingModule());

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;

  it('shows its own warning texts naming the prize, never the backend message', () => {
    chestSignal.set({
      ...MOCK_CHEST_DRAFT,
      warnings: [
        { code: 'PRIZE_WORTH_MORE_THAN_CHEST', message: 'Mensaje del backend', prizePosition: 1 },
        { code: 'EMPTY_RARITY_WITH_WEIGHT', message: 'Mensaje del backend', rarity: 'LEGENDARY' },
      ],
    });
    fixture.detectChanges();

    const text = host().textContent ?? '';
    expect(text).toContain('Poción de Vida vale más que el cofre.');
    expect(text).toContain('La rareza Legendaria tiene peso pero ningún premio');
    expect(text).not.toContain('Mensaje del backend');
  });

  it('renders the chest details, summary and prizes table', () => {
    expect(host().textContent).toContain('Cofre en Borrador');
    expect(host().textContent).toContain('Borrador');
    expect(host().textContent).toContain('300');
    expect(host().textContent).toContain('Escudo Simple');
    expect(host().textContent).toContain('Poción de Vida');
    expect(host().textContent).toContain('Hasta 5 por estudiante (por semana)');
  });

  it('shows each prize probability in the es-AR format', () => {
    const text = host().textContent ?? '';
    expect(text).toContain('60 %');
    expect(text).toContain('40 %');
  });

  it('opens publish confirm modal and calls publish when confirmed', () => {
    expect(component.publishModalOpen()).toBe(false);

    component.onPublish();

    expect(chestService.publish).toHaveBeenCalledWith('C1', '55');
    expect(toast.show).toHaveBeenCalledWith('success', expect.any(String));
  });

  it('calls delete when confirmed', () => {
    component.onDelete();

    expect(chestService.delete).toHaveBeenCalledWith('C1', '55');
    expect(toast.show).toHaveBeenCalledWith('success', expect.any(String));
  });

  it('calls deactivate when confirmed for a published chest', () => {
    chestSignal.set({ ...MOCK_CHEST_DRAFT, status: 'PUBLISHED' });
    fixture.detectChanges();

    component.onDeactivate();

    expect(chestService.deactivate).toHaveBeenCalledWith('C1', '55');
    expect(toast.show).toHaveBeenCalledWith('success', expect.any(String));
  });
});
