// @vitest-environment jsdom
import '@angular/compiler';
import { ActivatedRoute, Router } from '@angular/router';
import { Injector, runInInjectionContext } from '@angular/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { of } from 'rxjs';
import { ParameterHistoryPageComponent } from './parameter-history-page.component';
import { ParameterHistoryService } from '../../data-access/parameter-history.service';
import { ParameterHistoryEntry } from '../../data-access/parameter-history.model';

describe('ParameterHistoryPageComponent', () => {
  let component: ParameterHistoryPageComponent;
  let mockHistoryService: { getHistory: ReturnType<typeof vi.fn> };
  let mockRouter: { navigate: ReturnType<typeof vi.fn> };
  let mockActivatedRoute: { snapshot: { paramMap: { get: ReturnType<typeof vi.fn> } } };

  const sampleHistory: ParameterHistoryEntry[] = [
    {
      version: 2,
      value: 4,
      previousValue: 3,
      reason: 'Ajuste tras feedback',
      changedBy: 'admin-001',
      changedAt: '2026-09-26T12:00:00Z',
    },
    {
      version: 1,
      value: 3,
      previousValue: null,
      reason: 'SYSTEM_SEED',
      changedBy: 'SYSTEM',
      changedAt: '2026-09-25T12:00:00Z',
    },
  ];

  beforeEach(() => {
    mockHistoryService = {
      getHistory: vi.fn().mockReturnValue(of(sampleHistory)),
    };
    mockRouter = {
      navigate: vi.fn(),
    };
    mockActivatedRoute = {
      snapshot: {
        paramMap: {
          get: vi.fn().mockReturnValue('PAR-13'),
        },
      },
    };

    const injector = Injector.create({
      providers: [
        { provide: ParameterHistoryService, useValue: mockHistoryService },
        { provide: Router, useValue: mockRouter },
        { provide: ActivatedRoute, useValue: mockActivatedRoute },
      ],
    });

    component = runInInjectionContext(injector, () => new ParameterHistoryPageComponent());
  });

  it('should create the component', () => {
    expect(component).toBeTruthy();
  });

  it('should load history on init using route param', () => {
    component.ngOnInit();

    expect(component.paramKey()).toBe('PAR-13');
    expect(mockHistoryService.getHistory).toHaveBeenCalledWith('PAR-13');
    expect(component.historyEntries().length).toBe(2);
    expect(component.historyEntries()[0].version).toBe(2);
    expect(component.historyEntries()[0].previousValue).toBe(3);
  });

  it('should navigate back to /admin/parameters on goBack()', () => {
    component.goBack();
    expect(mockRouter.navigate).toHaveBeenCalledWith(['/admin/parameters']);
  });
});
