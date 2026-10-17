/**
 * Wire representation of one test class of the challenge's test repository.
 * `name` is the binary class name (nested classes use `$`).
 */
export interface TestClassWire {
  readonly name: string;
  readonly methods: readonly string[];
}

/**
 * Wire payload of `GET .../challenges/:id/test-tree?profile=<profileId>` (snake_case contract;
 * every key is a single word, so it needs no renaming).
 */
export interface TestTreeWire {
  readonly profile: string;
  readonly classes: readonly TestClassWire[];
}

/**
 * Domain representation of one test class and its test methods.
 */
export interface TestClass {
  readonly name: string;
  readonly methods: readonly string[];
}

/**
 * Domain representation of the test tree read for a challenge and a grading profile.
 */
export interface TestTree {
  readonly profileId: string;
  readonly classes: readonly TestClass[];
}

/**
 * Maps the wire test tree to the domain one. A missing class or method list counts as empty.
 * @param wire the payload returned by the API
 * @returns the domain test tree
 */
export function mapTestTree(wire: TestTreeWire): TestTree {
  return {
    profileId: wire.profile,
    classes: (wire.classes ?? []).map(testClass => ({
      name: testClass.name,
      methods: [...(testClass.methods ?? [])],
    })),
  };
}
