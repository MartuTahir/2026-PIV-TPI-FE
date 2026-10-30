import { TestBed } from '@angular/core/testing';
import { DefaultUrlSerializer } from '@angular/router';

import { NamedUrlSerializer, RouteNames } from './named-url-serializer';

describe('NamedUrlSerializer', () => {
  let serializer: NamedUrlSerializer;
  let names: RouteNames;
  const id = '550e8400-e29b-41d4-a716-446655440000';

  beforeEach(() => {
    names = TestBed.inject(RouteNames);
    names.replace('courses', [{ id, name: 'programacion-iii' }]);
    serializer = TestBed.runInInjectionContext(() => new NamedUrlSerializer());
  });

  it('resolves portable course links without a directory and preserves URL details', () => {
    names.clear('courses');
    const tree = serializer.parse(
      `/o/acme/courses/old-label~${id};view=all/general?tab=files#materials`,
    );
    expect(new DefaultUrlSerializer().serialize(tree)).toBe(
      `/o/acme/courses/${id};view=all/general?tab=files#materials`,
    );
    expect(
      serializer.parse('/courses/label~invalid/general').root.children['primary'].segments[1].path,
    ).toBe('label~invalid');
    expect(
      serializer.parse(`/chat/courses/label~${id}`).root.children['primary'].segments[2].path,
    ).toBe(`label~${id}`);
  });

  it('shows subject names but keeps the UUID in route parameters', () => {
    const tree = serializer.parse('/courses/programacion-iii/participants');
    expect(tree.root.children['primary'].segments[1].path).toBe(id);
    expect(serializer.serialize(tree)).toBe('/courses/programacion-iii/participants');
  });

  it('canonicalizes existing UUID links and preserves queries, matrix parameters and fragments', () => {
    const tree = serializer.parse(`/courses/${id};view=all/general?tab=files#materials`);
    expect(serializer.serialize(tree)).toBe(
      '/courses/programacion-iii;view=all/general?tab=files#materials',
    );
  });

  it('does not rewrite API IDs in queries, nested resources, other features or the input tree', () => {
    const fallback = new DefaultUrlSerializer();
    const tree = fallback.parse(`/courses/${id}/sections/${id}?cohortId=${id}`);
    const original = fallback.serialize(tree);
    expect(serializer.serialize(tree)).toBe(
      `/courses/programacion-iii/sections/${id}?cohortId=${id}`,
    );
    expect(fallback.serialize(tree)).toBe(original);
    expect(serializer.serialize(serializer.parse(`/roadmap/play/${id}`))).toBe(
      `/roadmap/play/${id}`,
    );
  });

  it('preserves auxiliary outlets and parent pointers on the original tree', () => {
    const tree = new DefaultUrlSerializer().parse(`/courses/${id}/(general//help:guide)`);
    const group = tree.root.children['primary'];
    const child = group.children['primary'];
    const parent = child.parent;
    expect(serializer.serialize(tree)).toContain('programacion-iii');
    expect(child.parent).toBe(parent);
  });

  it('rewrites organization course URLs while preserving the prefix and URL details', () => {
    const fallback = new DefaultUrlSerializer();
    const original = fallback.parse(`/o/acme/courses/${id};view=all/general?tab=files#materials`);
    const named = '/o/acme/courses/programacion-iii;view=all/general?tab=files#materials';
    expect(serializer.serialize(original)).toBe(named);
    expect(fallback.serialize(serializer.parse(named))).toBe(fallback.serialize(original));
    expect(fallback.serialize(original)).toContain(id);
    expect(serializer.serialize(serializer.parse('/o/acme'))).toBe('/o/acme');
  });

  it('drops names when the feature directory is cleared', () => {
    names.clear('courses');
    expect(serializer.serialize(serializer.parse(`/courses/${id}/general`))).toBe(
      `/courses/${id}/general`,
    );
  });

  it('resolves a shared link after a subject rename through its stable suffix', () => {
    names.replace('courses', [{ id, name: 'programacion-iii-nueva-abc123', key: 'abc123' }]);
    const tree = serializer.parse('/courses/programacion-iii-anterior-abc123/general');
    expect(tree.root.children['primary'].segments[1].path).toBe(id);
    expect(serializer.serialize(tree)).toBe('/courses/programacion-iii-nueva-abc123/general');
  });

  it('omits conflicting suffixes while retaining UUID routes', () => {
    names.replace('courses', [
      { id: 'first', name: 'first-abc', key: 'abc' },
      { id: 'second', name: 'second-abc', key: 'abc' },
    ]);
    expect(names.id('courses', 'first-abc')).toBeUndefined();
    expect(names.name('courses', 'first')).toBeUndefined();
    expect(serializer.serialize(serializer.parse('/courses/first/general'))).toBe(
      '/courses/first/general',
    );
  });
});
