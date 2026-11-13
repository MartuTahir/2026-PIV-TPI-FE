import { Signal, WritableSignal, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import type { GenericTableRow } from '@2026-p4-fe/ui';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it } from 'vitest';

import { HttpGenericService } from '../../../../core/http';
import { I18nPort } from '../../../../core/i18n';
import { ToastService } from '../../../../core/services/toast.service';
import { RankingDataPort } from '../../data-access/ranking-data.port';
import type { BackendStudentRankingView } from '../../data-access/ranking-http/backend-ranking.dto';
import { RankingSettingsPageComponent } from './ranking-settings-page.component';

interface PreviewState {
  displayedPreview: WritableSignal<BackendStudentRankingView | undefined>;
  rows: Signal<GenericTableRow[]>;
}

describe('ranking settings threshold-only preview', () => {
  let page: PreviewState;

  beforeEach(() => {
    const params = convertToParamMap({});
    TestBed.configureTestingModule({
      providers: [
        { provide: HttpGenericService, useValue: {} },
        { provide: ToastService, useValue: {} },
        { provide: RankingDataPort, useValue: {} },
        {
          provide: I18nPort,
          useValue: { lang: signal('es'), t: (key: string): string => key },
        },
        {
          provide: ActivatedRoute,
          useValue: { paramMap: of(params), snapshot: { paramMap: params } },
        },
      ],
    });
    page = TestBed.runInInjectionContext(
      () => new RankingSettingsPageComponent(),
    ) as unknown as PreviewState;
  });

  const preview = (): BackendStudentRankingView => ({
    role: 'STUDENT',
    visibility: 'COMPACT',
    me: null,
    top3: [],
    bottom3: [],
    list: [],
    totalEnrolled: 100,
    rankingOrder: 'XP',
    cutoffs: {
      p90: { position: 7, zone: 'p90', xpTotal: 900 },
      p10: { position: 91, zone: 'p10', xpTotal: 100 },
    },
  });

  it('uses the backend cutoff positions without requiring student stats or visible candidates', () => {
    page.displayedPreview.set(preview());

    expect(page.rows().map(row => row['id'])).toEqual(['p90', 'p10']);
    expect(page.rows().every(row => typeof row['label'] === 'string')).toBe(true);
  });

  it('omits P90 when the backend has no promotion candidate while preserving P10', () => {
    page.displayedPreview.set({
      ...preview(),
      cutoffs: { p90: null, p10: { position: 91, zone: 'p10' } },
    });

    expect(page.rows().map(row => row['id'])).toEqual(['p10']);
  });
});
