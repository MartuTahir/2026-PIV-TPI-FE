// @vitest-environment jsdom
import '@angular/compiler';
import { HttpClient } from '@angular/common/http';
import { Injector, runInInjectionContext } from '@angular/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { of } from 'rxjs';
import { ParametersService } from './parameters.service';
import { GlobalParameter } from './global-parameter.model';

describe('ParametersService', () => {
  let service: ParametersService;
  let mockHttpClient: { get: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    mockHttpClient = {
      get: vi.fn(),
    };

    const injector = Injector.create({
      providers: [
        { provide: ParametersService, useClass: ParametersService },
        { provide: HttpClient, useValue: mockHttpClient },
      ],
    });

    service = runInInjectionContext(injector, () => injector.get(ParametersService));
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should call GET /api/administration/parameters and return list', async () => {
    const mockData: GlobalParameter[] = [
      {
        key: 'PAR-13',
        name: 'Máximo de reintentos',
        description: 'Límite',
        value: 3,
        version: 1,
        status: 'CONFIRMED',
      },
    ];

    mockHttpClient.get.mockReturnValue(of(mockData));

    const result = await new Promise(resolve => {
      service.getParameters().subscribe(resolve);
    });

    expect(mockHttpClient.get).toHaveBeenCalledWith('/api/administration/parameters');
    expect(result).toEqual(mockData);
  });

  it('should call GET /api/administration/parameters/:key and return single parameter', async () => {
    const mockParam: GlobalParameter = {
      key: 'PAR-01',
      name: 'XP base',
      description: 'XP por dificultad',
      value: { easy: 100 },
      version: 2,
      status: 'CONFIRMED',
    };

    mockHttpClient.get.mockReturnValue(of(mockParam));

    const result = await new Promise(resolve => {
      service.getParameterByKey('PAR-01').subscribe(resolve);
    });

    expect(mockHttpClient.get).toHaveBeenCalledWith('/api/administration/parameters/PAR-01');
    expect(result).toEqual(mockParam);
  });
});
