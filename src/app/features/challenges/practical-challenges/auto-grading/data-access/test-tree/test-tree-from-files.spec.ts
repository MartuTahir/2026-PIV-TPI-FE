import { describe, expect, it } from 'vitest';

import { TEST_SOURCE_ROOTS, testTreeFromFiles } from './test-tree-from-files';

const DIJKSTRA_TEST = `package ar.edu.utn.dijkstra;

import org.junit.jupiter.api.Test;

class BasicDijkstraTest {
  @Test
  void testGrafoVacio() {
    assertTrue(true);
  }

  @Test
  public void testNodoAislado() throws Exception {}

  private Graph helper() { return null; }
}
`;

describe('testTreeFromFiles', () => {
  it('reads only the private tests root', () => {
    expect(TEST_SOURCE_ROOTS).toEqual(['tests/src/test/java/']);
  });

  it('lists each private test class with its test methods in source order', () => {
    const tree = testTreeFromFiles([
      {
        path: 'tests/src/test/java/ar/edu/utn/dijkstra/BasicDijkstraTest.java',
        content: DIJKSTRA_TEST,
      },
      { path: 'tests/grading.yml', content: 'version: 1' },
    ]);

    expect(tree).toEqual([
      {
        name: 'ar.edu.utn.dijkstra.BasicDijkstraTest',
        methods: ['testGrafoVacio', 'testNodoAislado'],
      },
    ]);
  });

  it('ignores the public tests, which live in the student repo', () => {
    const tree = testTreeFromFiles([
      { path: 'src/test/java/ar/edu/utn/visible/SumaParesTest.java', content: DIJKSTRA_TEST },
      { path: 'src/main/java/ar/edu/utn/Main.java', content: 'class Main {}' },
    ]);

    expect(tree).toEqual([]);
  });

  it('sorts the classes by name and keeps one class per fully qualified name', () => {
    const tree = testTreeFromFiles([
      {
        path: 'tests/src/test/java/b/Second.java',
        content: 'class Second { @Test void two() {} }',
      },
      { path: 'tests/src/test/java/a/First.java', content: 'class First { @Test void one() {} }' },
      {
        path: 'tests/src/test/java/a/First.java',
        content: 'class First { @Test void other() {} }',
      },
    ]);

    expect(tree).toEqual([
      { name: 'a.First', methods: ['one'] },
      { name: 'b.Second', methods: ['two'] },
    ]);
  });

  it('reads every JUnit 5 test annotation and skips annotation arguments and modifiers', () => {
    const content = `class ParamsTest {
      @org.junit.jupiter.api.Test void plain() {}
      @ParameterizedTest(name = "case {0}")
      @ValueSource(ints = {1, 2})
      @DisplayName("odd (numbers)")
      public static void parameterized(int value) {}
      @RepeatedTest(3) void repeated() {}
      @TestFactory Stream<DynamicTest> factory() { return null; }
      @TestTemplate void template() {}
      @Testing void notATest() {}
    }`;

    const tree = testTreeFromFiles([{ path: 'tests/src/test/java/ParamsTest.java', content }]);

    expect(tree[0].methods).toEqual(['plain', 'parameterized', 'repeated', 'factory', 'template']);
  });

  it('ignores test methods of nested classes, comments and strings', () => {
    const content = `class OuterTest {
      // @Test void commented() {}
      /* @Test void blockCommented() {} */
      @Test void outer() { String s = "@Test void inString() {"; char c = '{'; }
      @Nested class Inner {
        @Test void inner() {}
      }
    }`;

    const tree = testTreeFromFiles([{ path: 'tests/src/test/java/OuterTest.java', content }]);

    expect(tree).toEqual([{ name: 'OuterTest', methods: ['outer'] }]);
  });

  it('gives no classes when the template has no private test file', () => {
    expect(testTreeFromFiles([])).toEqual([]);
    expect(
      testTreeFromFiles([{ path: 'tests/src/test/java/README.md', content: '@Test' }]),
    ).toEqual([]);
  });

  it('keeps a test class that has no test method yet, with an empty method list', () => {
    const tree = testTreeFromFiles([
      { path: 'tests/src/test/java/a/EmptyTest.java', content: 'class EmptyTest {' },
    ]);

    expect(tree).toEqual([{ name: 'a.EmptyTest', methods: [] }]);
  });
});
