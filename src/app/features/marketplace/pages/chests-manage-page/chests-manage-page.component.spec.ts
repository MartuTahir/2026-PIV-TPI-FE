import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { PermissionsService } from '../../../../core/services/permissions.service';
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
