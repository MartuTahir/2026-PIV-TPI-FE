import { TestBed } from '@angular/core/testing';

import { describe, expect, it } from 'vitest';

import { provideFakeI18n } from '../../../../../core/i18n/i18n-testing';

import { SubmittedCodeComponent } from './submitted-code.component';

describe('SubmittedCodeComponent language highlighting', () => {
  it.each([
    ['JAVA', 'Main.java', 'java'],
    ['JAVA', 'frontend/src/main.ts', 'typescript'],
    ['JAVA', 'frontend/src/styles.scss', 'scss'],
    ['JAVA', 'frontend/src/index.html', 'html'],
    ['JAVA', 'frontend/notes.xyz', 'plaintext'],
    ['JAVASCRIPT', 'src/index.js', 'javascript'],
    ['JAVASCRIPT', 'src/index.mjs', 'javascript'],
    ['UNKNOWN', 'src/index.js', 'plaintext'],
  ])('resolves %s %s through the registry', (language, path, expected) => {
    TestBed.configureTestingModule({ providers: [provideFakeI18n()] });
    const fixture = TestBed.createComponent(SubmittedCodeComponent);
    fixture.componentRef.setInput('state', 'ready');
    fixture.componentRef.setInput('languageCode', language);
    fixture.componentRef.setInput('files', [{ path, content: 'source' }]);
    fixture.detectChanges();
    expect(fixture.componentInstance.language()).toBe(expected);
  });
});
