import { environment } from '../../../../../../../environments/environment';
// @ts-expect-error -- plain ESM mock module without type declarations (no allowJs in this project)
import * as testTreeMock from '../../../../../../../../mock-server/test-tree-api.mjs';

import { testTreeEndpoint } from './test-tree.resource';
import { TEST_TREE_OK_FIXTURE } from './testing/test-tree-ok.fixture';

/** Typed view of the mock module exports this contract relies on. */
interface TestTreeMockModule {
  readonly TEST_TREE_ROUTE: string;
  readonly buildTestTreeOk: () => unknown;
  readonly buildTestTreeEmpty: () => unknown;
}

const mock = testTreeMock as TestTreeMockModule;

describe('test-tree mock contract', () => {
  it('serves for tree-ok exactly the java21-junit tree of the spec', () => {
    expect(mock.buildTestTreeOk()).toEqual(TEST_TREE_OK_FIXTURE);
  });

  it('serves an empty class list for tree-empty', () => {
    expect(mock.buildTestTreeEmpty()).toEqual({ profile: 'java21-junit', classes: [] });
  });

  it('listens on the same path the frontend requests', () => {
    expect(mock.TEST_TREE_ROUTE).toBe(`${environment.apiUrl}${testTreeEndpoint(':id')}`);
  });
});
