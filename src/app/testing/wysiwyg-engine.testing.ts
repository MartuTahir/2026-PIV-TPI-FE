/**
 * Time a spec gives the first load of the WYSIWYG engine of `generic-markdown-editor`.
 * Loading Milkdown cold takes several seconds, more on a loaded machine.
 */
export const WYSIWYG_ENGINE_WARM_UP_TIMEOUT = 60_000;

/**
 * Loads the modules the kit's `wysiwyg` editor imports on demand, so the first test that renders
 * the editor does not pay for them inside its own timeout. Use it in `beforeAll` with
 * `WYSIWYG_ENGINE_WARM_UP_TIMEOUT`.
 */
export async function warmUpWysiwygEngine(): Promise<void> {
  await Promise.all([
    import('@milkdown/core'),
    import('@milkdown/preset-commonmark'),
    import('@milkdown/preset-gfm'),
    import('@milkdown/plugin-clipboard'),
    import('@milkdown/plugin-history'),
    import('@milkdown/plugin-listener'),
    import('@milkdown/utils'),
  ]);
}
