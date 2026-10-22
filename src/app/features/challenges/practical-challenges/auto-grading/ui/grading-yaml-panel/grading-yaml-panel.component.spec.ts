import { ComponentFixture, TestBed } from '@angular/core/testing';

import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';

import { GradingYamlPanelComponent } from './grading-yaml-panel.component';

describe('GradingYamlPanelComponent', () => {
  let fixture: ComponentFixture<GradingYamlPanelComponent>;

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;

  const text = (): string => host().textContent ?? '';

  const COMPILED = 'schemaVersion: 1\nprofile: java21-junit\nlimits:\n  timeoutSec: 20\n';

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [GradingYamlPanelComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(GradingYamlPanelComponent);
  });

  /**
   * Renders the panel with the given YAML texts.
   * @param published published YAML, or null when there is none
   * @param compiled compiled YAML of the working copy
   */
  function render(published: string | null, compiled: string = COMPILED): void {
    fixture.componentRef.setInput('compiledYaml', compiled);
    fixture.componentRef.setInput('publishedYaml', published);
    fixture.detectChanges();
  }

  it('shows the compiled YAML in a code block', () => {
    render(null);

    const codeBlock = host().querySelector('generic-code-block');
    expect(codeBlock).not.toBeNull();
    expect(codeBlock?.textContent).toContain('profile: java21-junit');
  });

  it('explains that there is nothing to compare against when the branch has no grading file', () => {
    render(null);

    expect(fixture.componentInstance.hasPublishedVersion()).toBe(false);
    expect(text()).toContain('Todavía no hay una versión guardada');
    expect(host().querySelector('app-monaco-diff-editor')).toBeNull();
  });

  it('offers the comparison once the branch has a committed grading file', () => {
    render('schemaVersion: 1\nprofile: java21-junit\n');

    expect(fixture.componentInstance.hasPublishedVersion()).toBe(true);
    expect(text()).not.toContain('Todavía no hay una versión guardada');
  });

  it('summarises the change with added and removed lines, without relying on colour', () => {
    render(COMPILED, `${COMPILED}  memoryMb: 512\n`);

    expect(text()).toContain('1 líneas agregadas y 0 líneas eliminadas');
  });

  it('says there are no changes when the committed YAML matches the compiled one', () => {
    render(COMPILED);

    expect(fixture.componentInstance.lineSummary()).toEqual({
      addedLines: 0,
      removedLines: 0,
      identical: true,
    });
    expect(text()).toContain('No hay cambios respecto de la versión guardada.');
  });

  it('counts a changed line as one addition and one removal', () => {
    render(
      'schemaVersion: 1\nprofile: python3-pytest\n',
      'schemaVersion: 1\nprofile: java21-junit\n',
    );

    expect(fixture.componentInstance.lineSummary()).toEqual({
      addedLines: 1,
      removedLines: 1,
      identical: false,
    });
  });

  it('gives each heading its own id so the sections are labelled uniquely', () => {
    render(null);

    const headings = Array.from(host().querySelectorAll('[id]')).map(node => node.id);
    expect(new Set(headings).size).toBe(headings.length);
    expect(fixture.componentInstance.yamlTitleId).not.toBe(fixture.componentInstance.diffTitleId);
  });
});
