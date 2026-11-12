import { draftFilesSignature } from './authoring-draft.store';
import {
  ComponentAddUndoStack,
  ComponentAddUndoSnapshot,
  changedSince,
} from './component-add-undo';

const snapshot = (
  name: string,
  files = [{ path: 'a.txt', content: name }],
): ComponentAddUndoSnapshot => {
  const merged = [...files, { path: `${name}/pom.xml`, content: '<project/>' }];
  return {
    files,
    openPaths: ['a.txt'],
    selectedPath: 'a.txt',
    pending: [],
    componentName: name,
    afterSignature: draftFilesSignature(merged),
  };
};

describe('ComponentAddUndoStack', () => {
  it('pop returns the last snapshot and leaves earlier ones', () => {
    const stack = new ComponentAddUndoStack();
    stack.push(snapshot('web-1'));
    stack.push(snapshot('web-2'));

    expect(stack.latest()?.componentName).toBe('web-2');
    expect(stack.pop()?.componentName).toBe('web-2');
    expect(stack.latest()?.componentName).toBe('web-1');
    expect(stack.size()).toBe(1);
    expect(stack.pop()?.componentName).toBe('web-1');
    expect(stack.pop()).toBeNull();
    expect(stack.size()).toBe(0);
  });

  it('clear forgets every snapshot', () => {
    const stack = new ComponentAddUndoStack();
    stack.push(snapshot('web-1'));

    stack.clear();

    expect(stack.latest()).toBeNull();
    expect(stack.size()).toBe(0);
  });

  it('keeps only the most recent snapshots', () => {
    const stack = new ComponentAddUndoStack();
    for (let index = 0; index < 30; index++) stack.push(snapshot(`web-${index}`));

    expect(stack.size()).toBeLessThan(30);
    expect(stack.latest()?.componentName).toBe('web-29');
  });
});

describe('changedSince', () => {
  const merged = [
    { path: 'a.txt', content: 'x' },
    { path: 'web/pom.xml', content: '<project/>' },
  ];
  const added = {
    ...snapshot('web'),
    afterSignature: draftFilesSignature(merged),
  };

  it('is false right after the add and true after an edit', () => {
    expect(changedSince(added, merged)).toBe(false);
    expect(changedSince(added, [...merged].reverse())).toBe(false);
    expect(changedSince(added, [{ ...merged[0], content: 'edited' }, merged[1]])).toBe(true);
    expect(changedSince(added, [merged[0]])).toBe(true);
  });
});
