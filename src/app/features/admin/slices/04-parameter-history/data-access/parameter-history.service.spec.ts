// @vitest-environment jsdom
import '@angular/compiler';
import { HttpClient } from '@angular/common/http';
import { Injector, runInInjectionContext } from '@angular/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { of } from 'rxjs';
import { ParameterHistoryService } from './parameter-history.service';
import { ParameterHistoryEntry } from './parameter-history.model';

describe('ParameterHistoryService', () => {
  let service: ParameterHistoryService;
  let mockHttpClient: { get: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    mockHttpClient = {
      get: vi.fn(),
    };

    const injector = Injector.create({
      providers: [
        { provide: ParameterHistoryService, useClass: ParameterHistoryService },
        { provide: HttpClient, useValue: mockHttpClient },
      ],
    });

    service = runInInjectionContext(injector, () => injector.get(ParameterHistoryService));
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should call GET /api/administration/parameters/:key/history', async () => {
    const mockHistory: ParameterHistoryEntry[] = [
      {
        version: 2,
        value: 4,
        previousValue: 3,
        reason: 'Adjusted after feedback',
        changedBy: 'admin-001',
        changedAt: '2026-09-26T12:00:00Z',
      },
    ];

    mockHttpClient.get.mockReturnValue(of(mockHistory));

    const result = await new Promise(resolve => {
      service.getHistory('PAR-13').subscribe(resolve);
    });

    expect(mockHttpClient.get).toHaveBeenCalledWith(
      '/api/administration/parameters/PAR-13/history',
    );
    expect(result).toEqual(mockHistory);
  });
});
