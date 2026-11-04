import * as monaco from 'monaco-editor/editor/editor.api';
import 'monaco-editor/languages/definitions/csharp/register';
import 'monaco-editor/languages/definitions/css/register';
// HTML pages of the course sections are written in this editor too.
import 'monaco-editor/languages/definitions/html/register';
import 'monaco-editor/languages/definitions/java/register';
import 'monaco-editor/languages/definitions/javascript/register';
import 'monaco-editor/languages/definitions/markdown/register';
import 'monaco-editor/languages/definitions/scss/register';
import 'monaco-editor/languages/definitions/sql/register';
import 'monaco-editor/languages/definitions/typescript/register';
import 'monaco-editor/languages/definitions/xml/register';
import 'monaco-editor/languages/definitions/yaml/register';

/** Monaco's stylesheet, built apart (`inject: false` in angular.json) so pages without it skip it. */
export const MONACO_STYLESHEET_HREF = 'monaco-editor.css';

/**
 * Adds Monaco's stylesheet once. It runs when this module loads, that is with the lazy chunk of
 * the page that holds an editor, so the styles download with that page and not with the app.
 */
export function ensureMonacoStylesheet(doc: Document | undefined = globalThis.document): void {
  if (!doc?.head || doc.querySelector('link[data-monaco-stylesheet]')) {
    return;
  }
  const link = doc.createElement('link');
  link.rel = 'stylesheet';
  link.href = MONACO_STYLESHEET_HREF;
  link.dataset['monacoStylesheet'] = '';
  doc.head.appendChild(link);
}

ensureMonacoStylesheet();

/**
 * Registers the web workers used by Monaco with the module worker pattern
 * supported by the Vite-based `@angular/build` application builder.
 */
self.MonacoEnvironment = {
  getWorker(_moduleId: string, label: string): Worker {
    switch (label) {
      case 'json':
        return new Worker(new URL('./workers/json.worker.ts', import.meta.url), {
          type: 'module',
          name: label,
        });
      case 'html':
        return new Worker(new URL('./workers/html.worker.ts', import.meta.url), {
          type: 'module',
          name: label,
        });
      case 'css':
      case 'scss':
      case 'less':
        return new Worker(new URL('./workers/css.worker.ts', import.meta.url), {
          type: 'module',
          name: label,
        });
      case 'typescript':
      case 'javascript':
        return new Worker(new URL('./workers/ts.worker.ts', import.meta.url), {
          type: 'module',
          name: label,
        });
      default:
        return new Worker(new URL('./workers/editor.worker.ts', import.meta.url), {
          type: 'module',
          name: label,
        });
    }
  },
};

export type MonacoCore = typeof monaco;
export default monaco;
