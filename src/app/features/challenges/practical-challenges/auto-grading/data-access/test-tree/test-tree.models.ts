/**
 * Domain representation of one test class and its test methods.
 * `name` is the binary class name (nested classes use `$`).
 */
export interface TestClass {
  readonly name: string;
  readonly methods: readonly string[];
}

/**
 * UI state of the test tree: `tree` when the template has test classes to pick from, `manual` when
 * it has none and the class and methods are typed by hand.
 */
export type TestTreeStatus = 'tree' | 'manual';
