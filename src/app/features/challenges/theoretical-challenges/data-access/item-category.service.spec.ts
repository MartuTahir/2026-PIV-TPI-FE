import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { ITEM_CATEGORIES_PATH, ItemCategoryService } from './item-category.service';

describe('ItemCategoryService (categories of a course)', () => {
  let service: ItemCategoryService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(ItemCategoryService);
    http = TestBed.inject(HttpTestingController);
  });

  const tick = (): void => TestBed.tick();
  const isList = (url: string): boolean => url.includes(ITEM_CATEGORIES_PATH);

  it('asks for nothing until a course is chosen', () => {
    tick();
    http.expectNone(request => isList(request.url));
  });

  it('lists the categories of the course with ?cohortId=', () => {
    service.useCourse('c-1');
    tick();
    const request = http.expectOne(r => isList(r.url));
    expect(request.request.method).toBe('GET');
    expect(request.request.params.get('cohortId')).toBe('c-1');
    request.flush([]);
  });

  it('creates a category in the course with ?cohortId=', () => {
    service.useCourse('c-1');
    tick();
    http.expectOne(r => isList(r.url)).flush([]);

    service.create('Angular').subscribe();
    const post = http.expectOne(r => r.method === 'POST' && isList(r.url));
    expect(post.request.params.get('cohortId')).toBe('c-1');
    expect(post.request.body).toEqual({ name: 'Angular' });
    post.flush({ id: 1, name: 'Angular', itemCount: 0, parentId: null });
    tick();
    http.match(r => isList(r.url));
  });

  it('does not call the backend to create without a course', () => {
    let failed: unknown;

    service.create('Angular').subscribe({
      error: (error: unknown) => {
        failed = error;
      },
    });

    http.expectNone(r => r.method === 'POST');
    expect(failed).toBeInstanceOf(Error);
  });

  it('creates a subcategory with ?parentId= next to the course', () => {
    service.useCourse('c-1');
    tick();
    http.expectOne(r => isList(r.url)).flush([]);

    service.create('Teoría', 7).subscribe();
    const post = http.expectOne(r => r.method === 'POST' && isList(r.url));
    expect(post.request.params.get('cohortId')).toBe('c-1');
    expect(post.request.params.get('parentId')).toBe('7');
    expect(post.request.body).toEqual({ name: 'Teoría' });
    post.flush({ id: 2, name: 'Teoría', itemCount: 0, parentId: 7 });
    tick();
    http.match(r => isList(r.url));
  });

  it('a first-level category sends no parentId', () => {
    service.useCourse('c-1');
    tick();
    http.expectOne(r => isList(r.url)).flush([]);

    service.create('Java').subscribe();
    const post = http.expectOne(r => r.method === 'POST' && isList(r.url));
    expect(post.request.params.has('parentId')).toBe(false);
    post.flush({ id: 1, name: 'Java', itemCount: 0, parentId: null });
    tick();
    http.match(r => isList(r.url));
  });

  it('follows the course: another course lists again', () => {
    service.useCourse('c-1');
    tick();
    http.expectOne(r => isList(r.url)).flush([]);
    service.useCourse('c-2');
    tick();
    const request = http.expectOne(r => isList(r.url));
    expect(request.request.params.get('cohortId')).toBe('c-2');
    request.flush([]);
  });
});
