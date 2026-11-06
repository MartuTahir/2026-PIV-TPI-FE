/**
 * Domain representation of one test class and its test methods.
 * `name` is the binary class name for a Java test (nested classes use `$`), or the path of the test
 * file below its component folder for a Vitest one: what the Sandbox reads in `select.classes`.
 * `component` is the composition component whose folder holds the test, absent for the legacy
 * private root (`tests/src/test/java/`), which belongs to no component.
 */
export interface TestClass {
  readonly name: string;
  readonly methods: readonly string[];
  readonly component?: string;
}

/**
 * UI state of the test tree: `tree` when the template has test classes to pick from, `manual` when
 * it has none and the class and methods are typed by hand.
 */
export type TestTreeStatus = 'tree' | 'manual';
