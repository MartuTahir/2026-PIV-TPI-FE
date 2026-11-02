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
    publish: ReturnType<typeof vi.fn>;
    deactivate: ReturnType<typeof vi.fn>;
    fetch: ReturnType<typeof vi.fn>;
  };
  let router: Router;
  let toast: { show: ReturnType<typeof vi.fn> };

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
      publish: vi.fn(() => of({ ...MOCK_CHEST, status: 'PUBLISHED' })),
      deactivate: vi.fn(() => of({ ...MOCK_CHEST, status: 'DEACTIVATED' })),
      fetch: vi.fn(() => of({ ...MOCK_CHEST, name: 'Cofre de otro', version: 7 })),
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

    toast = {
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

  describe('with the step editor (#14156)', () => {
    const editor = (): ChestEditorComponent =>
      fixture.debugElement.query(By.directive(ChestEditorComponent))
        .componentInstance as ChestEditorComponent;
    const event = (action: ChestEditorSubmit['action'], dirty = true): ChestEditorSubmit => ({
      action,
      request: { name: 'Cofre Modificado', coinPrice: 220, prizes: [] },
      dirty,
      prizeNames: [],
    });
    const button = (label: string): HTMLButtonElement =>
      Array.from(host().querySelectorAll<HTMLButtonElement>('button')).find(
        b => b.textContent?.trim() === label,
      )!;

    beforeEach(() => {
      fixture.componentRef.setInput('wizard', 'true');
      fixture.detectChanges();
    });

    it('saves the changes with the version, toasts and goes back to the list', () => {
      editor().submitted.emit(event('saveChanges'));

      expect(chestService.update).toHaveBeenCalledWith('C1', 42, {
        name: 'Cofre Modificado',
        coinPrice: 220,
        prizes: [],
        version: 3,
      });
      expect(toast.show).toHaveBeenCalledWith(
        'success',
        'Guardaste los cambios de «Cofre Existente».',
      );
      const target = vi.mocked(router.navigate).mock.calls.at(-1)?.[0] as unknown[];
      expect(target.at(-1)).toBe('chests');
    });

    it('publishes a draft with changes after saving them', () => {
      editor().submitted.emit(event('publish'));

      expect(chestService.update).toHaveBeenCalledTimes(1);
      expect(chestService.publish).toHaveBeenCalledWith('C1', 42);
    });

    it('offers to reload after a version conflict and keeps the notice once reloaded (CA4)', () => {
      chestService.update.mockReturnValueOnce(
        throwError(
          () =>
            new HttpErrorResponse({
              status: 409,
              error: {
                type: 'https://tpi.utn.frc/errors/chest-version-conflict',
                code: 'MARKET_CHEST_VERSION_CONFLICT',
                detail: 'Texto del backend',
                status: 409,
              },
            }),
        ),
      );
      editor().submitted.emit(event('saveChanges'));
      fixture.detectChanges();

      expect(host().textContent).toContain('No pudimos guardar los cambios');
      expect(host().textContent).not.toContain('Texto del backend');
      expect(router.navigate).not.toHaveBeenCalled();

      button('Recargar cofre').click();
      fixture.detectChanges();

      expect(chestService.fetch).toHaveBeenCalledWith('C1', 42);
      expect(editor().initialChest()?.version).toBe(7);
      expect(editor().value().name).toBe('Cofre de otro');
      expect(host().textContent).toContain('Cargamos la versión guardada del cofre');
      // The professor never sees the skeleton: the editor stays where it was.
      expect(host().querySelector('generic-skeleton')).toBeNull();
    });

    it('offers to retry without connection', () => {
      chestService.update.mockReturnValueOnce(
        throwError(() => new HttpErrorResponse({ status: 0 })),
      );
      editor().submitted.emit(event('saveChanges'));
      fixture.detectChanges();

      expect(host().textContent).toContain('No pudimos conectar con el Mercado');
      expect(button('Reintentar')).toBeDefined();
    });
  });
});
