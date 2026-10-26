import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { describe, expect, it, Mock, vi } from 'vitest';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import {
  FakeResource,
  fakeResource,
} from '../../../admin/slices/09-llm-providers/data-access/fake-resource.testing';
import { CohortContextFacade } from '../../../courses/data-access/cohort-context.facade';
import { EvaluatorSkillCatalogService } from '../../data-access/catalogs-api';
import { SEARCH_DEBOUNCE_MS } from '../../data-access/catalogs.models';
import { CourseEvaluatorSkillsService } from '../../data-access/evaluator-skills-api';
import { EvaluatorSkill } from '../../data-access/evaluator-skills.models';
import { SkillCatalogPageComponent } from './skill-catalog-page.component';

const skill = (key: string, name: string, tags: string[] = []): EvaluatorSkill => ({
  skill_key: key,
  name,
  description: `Sobre ${name}`,
  is_active: false,
  version: 2,
  visibility: 'PUBLIC',
  tags,
});

describe('SkillCatalogPageComponent', () => {
  let fixture: ComponentFixture<SkillCatalogPageComponent>;
  let page: SkillCatalogPageComponent;
  let catalog: FakeResource<EvaluatorSkill[] | undefined>;
  let content: Mock;
  let tag: () => string;

  function render(list: EvaluatorSkill[] | undefined): HTMLElement {
    catalog = fakeResource<EvaluatorSkill[] | undefined>(list);
    content = vi.fn((key: string) =>
      of({ skill_key: key, name: key, system_instruction: `Instrucción de ${key}`, version: 1 }),
    );
    TestBed.configureTestingModule({
      imports: [SkillCatalogPageComponent],
      providers: [
        provideFakeI18n(),
        {
          provide: EvaluatorSkillCatalogService,
          useValue: {
            catalogResource: (value: () => string): typeof catalog => {
              tag = value;
              return catalog;
            },
          },
        },
        { provide: CourseEvaluatorSkillsService, useValue: { content } },
        { provide: CohortContextFacade, useValue: { cohort: signal({ id: 'c1' }) } },
      ],
    });
    fixture = TestBed.createComponent(SkillCatalogPageComponent);
    page = fixture.componentInstance;
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('listsTheSkillsByNameAndFiltersByATag', () => {
    const host = render([skill('b', 'Rigor', ['pedagogia']), skill('a', 'Claridad')]);

    expect(page.skills().map(item => item.name)).toEqual(['Claridad', 'Rigor']);
    expect(host.textContent).toContain('pedagogia');

    page.search('  pedagogia ');
    expect(tag()).toBe('pedagogia');
  });

  it('filtersOnceTheTypingPauses', () => {
    vi.useFakeTimers();
    try {
      render([skill('a', 'Claridad')]);
      page.typed('peda');
      expect(tag()).toBe('');

      vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS);
      expect(tag()).toBe('peda');
    } finally {
      vi.useRealTimers();
    }
  });

  it('readsAnInstructionOnceWhenItsDisclosureOpens', async () => {
    render([skill('a', 'Claridad')]);

    page.toggleInstruction('a', false);
    page.toggleInstruction('a', true);
    page.toggleInstruction('a', true);
    await fixture.whenStable();

    expect(content).toHaveBeenCalledTimes(1);
    expect(page.instructionText(page.instruction('a'))).toBe('Instrucción de a');
  });

  it('aFailedInstructionCanBeAskedAgain', async () => {
    render([skill('a', 'Claridad')]);
    content.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 500 })));

    page.toggleInstruction('a', true);
    await fixture.whenStable();
    expect(page.instruction('a')?.status).toBe('error');
    expect(page.instructionText(page.instruction('a'))).toBe('');

    page.retryInstruction('a');
    await fixture.whenStable();
    expect(page.instruction('a')?.status).toBe('ready');
  });

  it('showsTheEmptyNoMatchAndErrorStates', () => {
    const host = render([]);
    expect(host.textContent).toContain('courses.calibration.skillCatalog.empty');

    page.search('nada');
    fixture.detectChanges();
    expect(host.textContent).toContain('courses.calibration.skillCatalog.noMatch');

    catalog.value.set(undefined);
    catalog.error.set(new HttpErrorResponse({ status: 500 }));
    fixture.detectChanges();
    expect(host.textContent).toContain('courses.calibration.skillCatalog.loadError');
  });
});
