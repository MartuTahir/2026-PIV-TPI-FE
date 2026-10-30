import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { ToastService } from '../../../../core/services/toast.service';
import { courseMarketContextDouble } from '../../../../testing/course-market-context.testing';
import { CatalogManageService } from '../../data-access/catalog-manage.service';
import { ChestManageService } from '../../data-access/chest-manage.service';
import { CHEST_STEP_EDITOR_ENABLED } from '../../data-access/chest-step-editor.flag';
import { ChestResponse } from '../../data-access/chest.models';
import { ChestEditManagePageComponent } from './chest-edit-manage-page.component';

const MOCK_CHEST: ChestResponse = {
  chestId: 42,
  courseId: 'C1',
  name: 'Cofre Existente',
  coinPrice: 200,
  status: 'DRAFT',
  showProbabilities: true,
  rarityWeights: { common: 60, rare: 25, epic: 12, legendary: 3 },
  prizes: [],
  warnings: [],
  createdAt: '',
  updatedAt: '',
  version: 3,
};

describe('ChestEditManagePageComponent', () => {
  let fixture: ComponentFixture<ChestEditManagePageComponent>;
  let chestService: {
    chest: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
  };
  let router: Router;

  /** Builds the page; `stepEditorEnabled` stands for `environment.chestStepEditorEnabled`. */
  async function setup(stepEditorEnabled = true): Promise<void> {
    chestService = {
      chest: vi.fn(() => ({
        value: signal(MOCK_CHEST),
        isLoading: signal(false),
        error: signal(null),
        reload: vi.fn(),
      })),
      update: vi.fn(() => of({ ...MOCK_CHEST, version: 4 })),
    };

    const catalogManage = {
      catalogResource: vi.fn(() => ({
        value: signal([]),
        isLoading: signal(false),
        error: signal(null),
      })),
    };

    const permissions = {
      can: vi.fn(() => true),
    };

    const toast = {
      show: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [ChestEditManagePageComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        { provide: ChestManageService, useValue: chestService },
        { provide: CatalogManageService, useValue: catalogManage },
        courseMarketContextDouble(signal(false), {
          name: signal('Curso'),
        }),
        { provide: PermissionsService, useValue: permissions },
        { provide: ToastService, useValue: toast },
        { provide: CHEST_STEP_EDITOR_ENABLED, useValue: stepEditorEnabled },
      ],
    }).compileComponents();

    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);

    fixture = TestBed.createComponent(ChestEditManagePageComponent);
    fixture.componentRef.setInput('courseId', 'C1');
    fixture.componentRef.setInput('chestId', '42');
    fixture.detectChanges();
  }

  beforeEach(() => setup());

  afterEach(() => TestBed.resetTestingModule());

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;

  it('renders edit page title and loads chest data into the form', () => {
    expect(host().textContent).toContain('Editar cofre');
    expect(host().querySelector('app-chest-form')).not.toBeNull();
  });

  it('sends the version when updating the chest', () => {
    const payload = {
      name: 'Cofre Modificado',
      coinPrice: 220,
      showProbabilities: true,
      rarityWeights: { common: 60, rare: 25, epic: 12, legendary: 3 },
      purchaseLimit: null,
      prizes: [],
    };

    fixture.componentInstance.onSubmit(payload);

    expect(chestService.update).toHaveBeenCalledWith('C1', '42', {
      ...payload,
      version: 3,
    });
  });

  it('renders app-chest-editor when the query param is wizard=true', () => {
    fixture.componentRef.setInput('wizard', 'true');
    fixture.detectChanges();

    expect(host().querySelector('app-chest-editor')).not.toBeNull();
    expect(host().querySelector('app-chest-form')).toBeNull();
  });

  it('keeps the chest form for wizard=false or a bare wizard param', () => {
    for (const value of ['false', '']) {
      fixture.componentRef.setInput('wizard', value);
      fixture.detectChanges();

      expect(host().querySelector('app-chest-form')).not.toBeNull();
      expect(host().querySelector('app-chest-editor')).toBeNull();
    }
  });

  it('keeps the chest form when the environment turns the step editor off', async () => {
    TestBed.resetTestingModule();
    await setup(false);
    fixture.componentRef.setInput('wizard', 'true');
    fixture.detectChanges();

    expect(host().querySelector('app-chest-form')).not.toBeNull();
    expect(host().querySelector('app-chest-editor')).toBeNull();
  });
});
