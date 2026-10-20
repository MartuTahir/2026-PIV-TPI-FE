import { TestBed } from '@angular/core/testing';

import { AppealReviewState } from './appeal-review-state.service';

describe('AppealReviewState', () => {
  let state: AppealReviewState;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    state = TestBed.inject(AppealReviewState);
  });

  it('remembers the messages sent for review', () => {
    state.markPending('m-1');

    expect(state.isPending('m-1')).toBe(true);
    expect(state.isPending('m-2')).toBe(false);
  });

  it('keeps only the rejected message as removed when two are pending', () => {
    state.markPending('m-1');
    state.markPending('m-2');

    state.resolve('m-1', 'REJECTED');

    expect(state.isRemoved('m-1')).toBe(true);
    expect(state.isPending('m-1')).toBe(false);
    expect(state.isRemoved('m-2')).toBe(false);
    expect(state.isPending('m-2')).toBe(true);
  });

  it('clears the pending mark of an accepted message without removing it', () => {
    state.markPending('m-1');

    state.resolve('m-1', 'ACCEPTED');

    expect(state.isPending('m-1')).toBe(false);
    expect(state.isRemoved('m-1')).toBe(false);
  });

  it('ignores a verdict for a message that was not sent for review in this session', () => {
    state.markPending('m-1');

    state.resolve('m-9', 'REJECTED');

    expect(state.isRemoved('m-9')).toBe(false);
    expect(state.isPending('m-1')).toBe(true);
  });

  it('shows a message sent for review again as pending, not removed', () => {
    state.markPending('m-1');
    state.resolve('m-1', 'REJECTED');

    state.markPending('m-1');

    expect(state.isPending('m-1')).toBe(true);
    expect(state.isRemoved('m-1')).toBe(false);
  });
});
