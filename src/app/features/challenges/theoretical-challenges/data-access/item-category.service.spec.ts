import { HttpContext } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { HttpGenericService, SKIP_ERROR_TOAST } from '../../../../core/http';

import { ITEM_CATEGORIES_PATH, ItemCategoryService } from './item-category.service';

describe('ItemCategoryService (HU110)', () => {
  const setup = (): {
    service: ItemCategoryService;
    resource: ReturnType<typeof vi.fn>;
    post: ReturnType<typeof vi.fn>;
    put: ReturnType<typeof vi.fn>;
  } => {
    const resource = vi.fn().mockReturnValue({ reload: vi.fn() });
    const post = vi.fn().mockReturnValue(of({}));
    const put = vi.fn().mockReturnValue(of([]));
    TestBed.configureTestingModule({
      providers: [{ provide: HttpGenericService, useValue: { resource, post, put } }],
    });
    return { service: TestBed.inject(ItemCategoryService), resource, post, put };
  };

  const contextOf = (options: unknown): HttpContext =>
    (options as { context: HttpContext }).context;

  it('reads the categories without the global toast, since the manager shows the failure', () => {
    const { resource } = setup();

    const request = (resource.mock.calls[0][0] as () => { url: string; context: HttpContext })();
    expect(request.url).toBe(ITEM_CATEGORIES_PATH);
    expect(request.context.get(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('creates, renames and assigns without the global toast: each screen explains the failure', () => {
    const { service, post, put } = setup();

    service.create('POO').subscribe();
    service.rename(7, 'Herencia').subscribe();
    service.assign(4, [7]).subscribe();

    expect(contextOf(post.mock.calls[0][2]).get(SKIP_ERROR_TOAST)).toBe(true);
    expect(put.mock.calls.map(call => contextOf(call[2]).get(SKIP_ERROR_TOAST))).toEqual([
      true,
      true,
    ]);
  });
});
