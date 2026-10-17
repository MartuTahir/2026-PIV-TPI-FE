import { METHODS_CARD_TYPE_ID, TestCard } from '../cards/test-card.model';

import { MethodListErrorCode, isValidBinaryClassName, parseMethodList } from './java-names';
import { TestTreeStatus } from './test-tree.resource';
import { TestClass } from './test-tree.models';

/** Problem of the class of a card. */
export type ClassNameError = 'required' | 'invalid' | 'notInTree';

/** Problem of the methods of a card; `name` is the offending method, when there is one. */
export interface MethodsError {
  readonly code: 'required' | MethodListErrorCode;
  readonly name?: string;
}

/** Local errors of the class and methods of one card. */
export interface ClassMethodsErrors {
  readonly className: ClassNameError | null;
  readonly methods: readonly MethodsError[];
}

/** What the validation needs to know about the test tree. */
export interface TestTreeSnapshot {
  readonly status: TestTreeStatus;
  readonly classes: readonly TestClass[];
}

/**
 * Validates the class and methods of a card like the Sandbox does (HU-8.3-T6 and T7): a class is
 * required and must be a binary name; with a tree it must still be in it (not judged while loading).
 * A methods card needs at least one valid, unrepeated method and at most 100; a whole-class card
 * ignores its methods.
 * @param card the class-related fields of the card
 * @param tree the current test tree state
 * @returns the class error and the method errors
 */
export function validateClassMethods(
  card: Pick<TestCard, 'typeId' | 'className' | 'methods'>,
  tree: TestTreeSnapshot,
): ClassMethodsErrors {
  return { className: classNameError(card.className, tree), methods: methodsErrors(card) };
}

/**
 * Number of local errors, for the collapsed card header.
 * @param errors class and method errors of a card
 * @returns how many errors there are
 */
export function countClassMethodsErrors(errors: ClassMethodsErrors): number {
  return (errors.className ? 1 : 0) + errors.methods.length;
}

function classNameError(className: string, tree: TestTreeSnapshot): ClassNameError | null {
  if (className === '') {
    return 'required';
  }
  if (tree.status === 'tree') {
    return tree.classes.some(testClass => testClass.name === className) ? null : 'notInTree';
  }
  if (tree.status === 'loading') {
    return null;
  }
  return isValidBinaryClassName(className) ? null : 'invalid';
}

function methodsErrors(card: Pick<TestCard, 'typeId' | 'methods'>): MethodsError[] {
  if (card.typeId !== METHODS_CARD_TYPE_ID) {
    return [];
  }
  if (card.methods.length === 0) {
    return [{ code: 'required' }];
  }
  return [...parseMethodList(card.methods.join(',')).errors];
}
