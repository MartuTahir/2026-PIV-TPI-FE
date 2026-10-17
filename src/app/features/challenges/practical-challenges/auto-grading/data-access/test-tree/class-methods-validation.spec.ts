import { TEST_TREE_OK_FIXTURE } from './testing/test-tree-ok.fixture';
import { countClassMethodsErrors, validateClassMethods } from './class-methods-validation';

const TREE = { status: 'tree' as const, classes: TEST_TREE_OK_FIXTURE.classes };
const MANUAL = { status: 'manual' as const, classes: [] };
const BASIC = 'ar.edu.utn.dijkstra.BasicDijkstraTest';

describe('validateClassMethods', () => {
  it('accepts a class of the tree with one of its methods', () => {
    const errors = validateClassMethods(
      { typeId: 'methods', className: BASIC, methods: ['testGrafoVacio'] },
      TREE,
    );

    expect(errors).toEqual({ className: null, methods: [] });
    expect(countClassMethodsErrors(errors)).toBe(0);
  });

  it('requires at least one method on a methods card', () => {
    const errors = validateClassMethods({ typeId: 'methods', className: BASIC, methods: [] }, TREE);

    expect(errors.methods).toEqual([{ code: 'required' }]);
  });

  it('ignores the methods of a whole-class card', () => {
    const errors = validateClassMethods({ typeId: 'class', className: BASIC, methods: [] }, TREE);

    expect(errors).toEqual({ className: null, methods: [] });
  });

  it('flags a class that is no longer in the tree', () => {
    const errors = validateClassMethods(
      { typeId: 'class', className: 'ar.edu.utn.Gone', methods: [] },
      TREE,
    );

    expect(errors.className).toBe('notInTree');
  });

  it('requires a class', () => {
    expect(
      validateClassMethods({ typeId: 'class', className: '', methods: [] }, MANUAL).className,
    ).toBe('required');
  });

  it('validates typed names like the Sandbox in manual mode', () => {
    const errors = validateClassMethods(
      { typeId: 'methods', className: 'ar.edu.9utn.Foo', methods: ['ok', 'class', 'ok'] },
      MANUAL,
    );

    expect(errors.className).toBe('invalid');
    expect(errors.methods).toEqual([
      { code: 'invalidName', name: 'class' },
      { code: 'duplicate', name: 'ok' },
    ]);
    expect(countClassMethodsErrors(errors)).toBe(3);
  });

  it('flags more than 100 methods on one card', () => {
    const methods = Array.from({ length: 101 }, (_, index) => `m${index}`);
    const errors = validateClassMethods({ typeId: 'methods', className: 'Foo', methods }, MANUAL);

    expect(errors.methods).toEqual([{ code: 'tooMany' }]);
  });

  it('does not judge the class while the tree is loading', () => {
    const errors = validateClassMethods(
      { typeId: 'class', className: 'ar.edu.utn.Gone', methods: [] },
      { status: 'loading', classes: [] },
    );

    expect(errors.className).toBeNull();
  });
});
