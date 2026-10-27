import { expect } from 'vitest';

import { unsavedChangesGuard } from '../../core/guards/unsaved-changes.guard';
import { COMMUNITY_ROUTES } from './community.routes';

describe('Community editor routes', () => {
  it('opens the canonical editor and protects its draft', () => {
    const editor = COMMUNITY_ROUTES.find(route => route.path === 'new');
    expect(editor).toBeDefined();
    expect(editor?.canActivate).toHaveLength(1);
    expect(editor?.canDeactivate).toContain(unsavedChangesGuard);
    expect(editor?.loadComponent).toBeDefined();
  });

  it('protects the inline edits and the answer draft of a thread', () => {
    const thread = COMMUNITY_ROUTES.find(route => route.path === 'posts/:postId');
    expect(thread?.canDeactivate).toContain(unsavedChangesGuard);
  });

  it('preserves the draft guard and editor for existing question links', async () => {
    const canonical = COMMUNITY_ROUTES.find(route => route.path === 'new');
    const legacy = COMMUNITY_ROUTES.find(route => route.path === 'posts/new');
    expect(legacy?.canActivate).toHaveLength(1);
    expect(legacy?.canDeactivate).toContain(unsavedChangesGuard);
    expect(await legacy?.loadComponent?.()).toBe(await canonical?.loadComponent?.());
  });
});
