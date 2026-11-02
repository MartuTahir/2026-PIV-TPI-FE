import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { ToastService } from '../../../../core/services/toast.service';
import { courseMarketContextDouble } from '../../../../testing/course-market-context.testing';
import { CatalogManageService } from '../../data-access/catalog-manage.service';
import { ChestManageService } from '../../data-access/chest-manage.service';
import { CHEST_STEP_EDITOR_ENABLED } from '../../data-access/chest-step-editor.flag';
import { ChestEditorSubmit } from '../../data-access/chest-editor-session';
import { ChestResponse } from '../../data-access/chest.models';
import { ChestEditorComponent } from '../../ui/chest-editor/chest-editor.component';
import { ChestPublishManagePageComponent } from './chest-publish-manage-page.component';

const MOCK_CREATED: ChestResponse = {
  chestId: 99,
  courseId: 'C1',
  name: 'Nuevo Cofre',
  coinPrice: 150,
  status: 'DRAFT',
  showProbabilities: true,
  rarityWeights: { common: 60, rare: 25, epic: 12, legendary: 3 },
  prizes: [],
  warnings: [],
  createdAt: '',
  updatedAt: '',
  version: 1,
};

describe('ChestPublishManagePageComponent', () => {
  let fixture: ComponentFixture<ChestPublishManagePageComponent>;
  let chestService: { create: ReturnType<typeof vi.fn>; publish: ReturnType<typeof vi.fn> };
  let toast: { show: ReturnType<typeof vi.fn> };
  let router: Router;
  let offersError: ReturnType<typeof signal<unknown>>;
  let reloadOffers: ReturnType<typeof vi.fn>;
  let offersLoading: ReturnType<typeof signal<boolean>>;

  /** Builds the page; `stepEditorEnabled` stands for `environment.chestStepEditorEnabled`. */
  async function setup(stepEditorEnabled = true): Promise<void> {
    chestService = {
      create: vi.fn(() => of(MOCK_CREATED)),
      publish: vi.fn(() => of({ ...MOCK_CREATED, status: 'PUBLISHED' })),
    };

    offersError = signal<unknown>(null);
    reloadOffers = vi.fn();
    offersLoading = signal(false);
    const catalogManage = {
      catalogResource: vi.fn(() => ({
        value: signal([
          { id: 1, name: 'Escudo', coinPrice: 50, itemType: 'SHIELD' },
          { id: 2, name: 'Vida', coinPrice: 150, itemType: 'LIFE' },
        ]),
        isLoading: offersLoading,
        error: offersError,
        reload: reloadOffers,
      })),
    };

    const permissions = {
      can: vi.fn(() => true),
    };

    toast = {
      show: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [ChestPublishManagePageComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        { provide: ChestManageService, useValue: chestService },
        { provide: CatalogManageService, useValue: catalogManage },
        courseMarketContextDouble(signal(false), {
          name: signal('Curso de Prueba'),
        }),
        { provide: PermissionsService, useValue: permissions },
        { provide: ToastService, useValue: toast },
        { provide: CHEST_STEP_EDITOR_ENABLED, useValue: stepEditorEnabled },
      ],
    }).compileComponents();

    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);

    fixture = TestBed.createComponent(ChestPublishManagePageComponent);
    fixture.componentRef.setInput('courseId', 'C1');
    fixture.detectChanges();
  }

  beforeEach(() => setup());

  afterEach(() => TestBed.resetTestingModule());

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;

  it('renders the page title and the chest form', () => {
    expect(host().textContent).toContain('Crear cofre');
    expect(host().querySelector('app-chest-form')).not.toBeNull();
  });

  it('calls create on the chest service when the form submits', () => {
    const payload = {
      name: 'Nuevo Cofre',
      coinPrice: 150,
      showProbabilities: true,
      rarityWeights: { common: 60, rare: 25, epic: 12, legendary: 3 },
      purchaseLimit: null,
      prizes: [],
    };

    fixture.componentInstance.onSubmit(payload);

    expect(chestService.create).toHaveBeenCalledWith('C1', payload);
  });

  it('shows a load error with a retry instead of an empty prize picker when the offers fail', () => {
    offersError.set(new Error('502'));
    fixture.detectChanges();

    expect(host().querySelector('app-chest-form')).toBeNull();
    const errorState = host().querySelector('app-error-state')!;
    expect(errorState.textContent).toContain('No se pudieron cargar las ofertas del curso');

    const retry = Array.from(errorState.querySelectorAll('button')).find(b =>
      b.textContent?.includes('Reintentar'),
    )!;
    retry.click();
    expect(reloadOffers).toHaveBeenCalled();
  });

  it('waits with a skeleton while the offers load, without an empty prize picker', () => {
    offersLoading.set(true);
    fixture.detectChanges();

    expect(host().querySelector('generic-skeleton')).not.toBeNull();
    expect(host().querySelector('app-chest-form')).toBeNull();
    expect(host().textContent).not.toContain('No hay ofertas');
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

  describe('with the step editor (#14156)', () => {
    const editor = (): ChestEditorComponent =>
      fixture.debugElement.query(By.directive(ChestEditorComponent))
        .componentInstance as ChestEditorComponent;
    const event = (action: ChestEditorSubmit['action'], dirty = true): ChestEditorSubmit => ({
      action,
      request: { name: 'Nuevo Cofre', coinPrice: 150, prizes: [] },
      dirty,
      prizeNames: [],
    });

    beforeEach(() => {
      fixture.componentRef.setInput('wizard', 'true');
      fixture.detectChanges();
    });

    it('saves a draft, toasts and goes back to the list', () => {
      editor().submitted.emit(event('saveDraft'));

      expect(chestService.create).toHaveBeenCalledTimes(1);
      expect(chestService.publish).not.toHaveBeenCalled();
      expect(toast.show).toHaveBeenCalledWith('success', 'Guardaste «Nuevo Cofre» como borrador.');
      const target = vi.mocked(router.navigate).mock.calls.at(-1)?.[0] as unknown[];
      expect(target.at(-1)).toBe('chests');
    });

    it('publishes a new chest in two calls', () => {
      editor().submitted.emit(event('publish'));

      expect(chestService.create).toHaveBeenCalledTimes(1);
      expect(chestService.publish).toHaveBeenCalledWith('C1', 99);
      expect(toast.show).toHaveBeenCalledWith('success', 'Publicaste «Nuevo Cofre».');
    });

    it('keeps the saved draft when publishing fails, and the retry does not create another', () => {
      chestService.publish.mockReturnValueOnce(
        throwError(() => new HttpErrorResponse({ status: 0 })),
      );
      editor().submitted.emit(event('publish'));
      fixture.detectChanges();

      expect(host().textContent).toContain('No pudimos publicar el cofre');
      expect(host().textContent).toContain('Los cambios sí quedaron guardados.');
      expect(editor().initialChest()?.chestId).toBe(99);
      expect(editor().isDirty()).toBe(false);
      expect(router.navigate).not.toHaveBeenCalled();

      editor().submitted.emit(event('publish', editor().isDirty()));

      expect(chestService.create).toHaveBeenCalledTimes(1);
      expect(chestService.publish).toHaveBeenCalledTimes(2);
      expect(router.navigate).toHaveBeenCalled();
    });
  });
});
