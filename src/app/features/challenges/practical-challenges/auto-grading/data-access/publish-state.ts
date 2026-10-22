/**
 * Outcome of the last publish of the correction (HU-9.3-T5): nothing sent yet, request in flight,
 * done or failed. The authoring page owns the request and writes the state back to the screen.
 */
export type PublishState = 'idle' | 'publishing' | 'published' | 'failed';
