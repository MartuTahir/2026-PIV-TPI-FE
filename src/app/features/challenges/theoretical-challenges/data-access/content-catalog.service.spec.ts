import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { describe, expect, it, vi } from 'vitest';

import { HttpGenericService } from '../../../../core/http';

import { CONTENTS_PATH, ContentCatalogService } from './content-catalog.service';

describe('ContentCatalogService', () => {
  const post = vi.fn();
  const httpStub = { post, resource: vi.fn(() => ({ reload: vi.fn() })) };

  const service = (): ContentCatalogService => {
    post.mockReset();
    post.mockReturnValue(of({}));
    TestBed.configureTestingModule({
      providers: [{ provide: HttpGenericService, useValue: httpStub }],
    });
    return TestBed.inject(ContentCatalogService);
  };

  const ITEMS = [{ itemVersionId: 10, orden: 1, puntaje: 100 }];

  describe('compose (HU71)', () => {
    it('sends the scale the professor chose, with the points already on 100', () => {
      service().compose('challenge-1', ITEMS, 10).subscribe();

      expect(post).toHaveBeenCalledWith(CONTENTS_PATH, {
        challengeId: 'challenge-1',
        items: ITEMS,
        gradeScale: 10,
      });
    });

    it('sends the scale of 100 when none is given', () => {
      service().compose('challenge-1', ITEMS).subscribe();

      expect(post).toHaveBeenCalledWith(CONTENTS_PATH, {
        challengeId: 'challenge-1',
        items: ITEMS,
        gradeScale: 100,
      });
    });
  });
});
