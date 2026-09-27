// @vitest-environment jsdom
import '@angular/compiler';
import { Router } from '@angular/router';
import { Injector, runInInjectionContext } from '@angular/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { of, throwError } from 'rxjs';
import { ParameterCatalogPageComponent } from './parameter-catalog-page.component';
import { ParametersService } from '../../data-access/parameters.service';
import { AuthService } from '../../../../../../core/auth/auth.service';
import { GlobalParameter } from '../../data-access/global-parameter.model';

describe('ParameterCatalogPageComponent', () => {
  let component: ParameterCatalogPageComponent;
  let mockParametersService: { getParameters: ReturnType<typeof vi.fn> };
  let mockAuthService: { roles: ReturnType<typeof vi.fn> };
  let mockRouter: { navigate: ReturnType<typeof vi.fn> };

  const sampleApiParams: GlobalParameter[] = [
    {
      key: 'PAR-01',
      name: 'Intentos diarios',
      description: 'Límite de envíos',
      status: 'CONFIRMED',
      valueType: 'INTEGER',
      value: 10,
      version: 1,
      consumers: ['T03'],
    },
    {
      key: 'PAR-19',
      name: 'Tiempo de gracia',
      description: 'Candidato T05',
      status: 'CANDIDATE',
      valueType: 'INTEGER',
      value: 30,
      version: 1,
      consumers: ['T05'],
    },
  ];

  beforeEach(() => {
    mockParametersService = {
      getParameters: vi.fn().mockReturnValue(of(sampleApiParams)),
    };
    mockAuthService = {
      roles: vi.fn().mockReturnValue('ADMIN'),
    };
    mockRouter = {
      navigate: vi.fn(),
    };

    const injector = Injector.create({
      providers: [
        { provide: ParametersService, useValue: mockParametersService },
        { provide: AuthService, useValue: mockAuthService },
        { provide: Router, useValue: mockRouter },
      ],
    });

    component = runInInjectionContext(injector, () => new ParameterCatalogPageComponent());
  });

  it('should create the component', () => {
    expect(component).toBeTruthy();
  });

  it('should load API parameters and combine with 6 external parameters', () => {
    component.ngOnInit();

    expect(mockParametersService.getParameters).toHaveBeenCalled();
    expect(component.apiParameters().length).toBe(2);
    // 2 API params + 6 external constants = 8 total
    expect(component.allParameters().length).toBe(8);
    expect(component.totalCount()).toBe(8);
    expect(component.confirmedCount()).toBe(1);
    expect(component.candidateCount()).toBe(1);
    expect(component.externalCount()).toBe(6);
  });

  it('should filter parameters by search query', () => {
    component.ngOnInit();

    component.searchQuery.set('PAR-19');
    expect(component.filteredParameters().length).toBe(1);
    expect(component.filteredParameters()[0].key).toBe('PAR-19');

    component.searchQuery.set('gracia');
    expect(component.filteredParameters().length).toBe(1);
    expect(component.filteredParameters()[0].key).toBe('PAR-19');
  });

  it('should filter parameters by selected tab', () => {
    component.ngOnInit();

    component.selectedTab.set('CONFIRMED');
    expect(component.filteredParameters().every(p => p.status === 'CONFIRMED')).toBe(true);

    component.selectedTab.set('CANDIDATE');
    expect(component.filteredParameters().every(p => p.status === 'CANDIDATE')).toBe(true);

    component.selectedTab.set('EXTERNAL');
    expect(
      component
        .filteredParameters()
        .every(p => p.status === 'EXTERNAL' || p.status === 'SUSPENDED'),
    ).toBe(true);
  });

  it('should detect read-only mode for teacher / non-admin role', () => {
    mockAuthService.roles.mockReturnValue('teacher');
    expect(component.isReadOnly()).toBe(true);
  });

  it('should open edit modal for DB parameters when user is ADMIN', () => {
    component.ngOnInit();
    const param = sampleApiParams[0];

    component.openEditModal(param);

    expect(component.selectedParamForEdit()).toBe(param);
    expect(component.isEditModalOpen()).toBe(true);
  });

  it('should NOT open edit modal when user is teacher (read-only)', () => {
    mockAuthService.roles.mockReturnValue('teacher');
    const param = sampleApiParams[0];

    component.openEditModal(param);

    expect(component.selectedParamForEdit()).toBeNull();
    expect(component.isEditModalOpen()).toBe(false);
  });

  it('should NOT open edit modal for EXTERNAL or SUSPENDED parameters', () => {
    const extParam: GlobalParameter = {
      key: 'PAR-03',
      name: 'Monedas',
      description: 'Ext',
      status: 'EXTERNAL',
      valueType: 'INTEGER',
      value: null,
      version: 0,
      consumers: ['T09'],
    };

    component.openEditModal(extParam);

    expect(component.selectedParamForEdit()).toBeNull();
    expect(component.isEditModalOpen()).toBe(false);
  });

  it('should update parameter in apiParameters when onModalSaved is called', () => {
    component.ngOnInit();
    const updated: GlobalParameter = {
      ...sampleApiParams[0],
      value: 15,
      version: 2,
    };

    component.onModalSaved(updated);

    expect(component.isEditModalOpen()).toBe(false);
    const found = component.apiParameters().find(p => p.key === 'PAR-01');
    expect(found?.value).toBe(15);
    expect(found?.version).toBe(2);
  });

  it('should close edit modal on onModalClosed', () => {
    component.isEditModalOpen.set(true);
    component.onModalClosed();
    expect(component.isEditModalOpen()).toBe(false);
  });

  it('should navigate to history page on viewHistory', () => {
    component.viewHistory('PAR-01');
    expect(mockRouter.navigate).toHaveBeenCalledWith(['/admin/parameters/PAR-01/history']);
  });

  it('should handle API load error gracefully', () => {
    mockParametersService.getParameters.mockReturnValue(
      throwError(() => ({ error: { message: 'Backend unreachable' } })),
    );

    component.loadCatalog();

    expect(component.loading()).toBe(false);
    expect(component.errorMessage()).toBe('Backend unreachable');
  });
});
