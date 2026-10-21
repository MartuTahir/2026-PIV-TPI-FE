import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, Mock, vi } from 'vitest';

import { provideFakeI18n } from '../../../../../../core/i18n/i18n-testing';
import {
  Page,
  RubricVersion,
} from '../../../../../course-calibration/data-access/calibration.models';
import {
  FakeResource,
  fakeResource,
} from '../../../09-llm-providers/data-access/fake-resource.testing';
import { RubricTemplatesService } from '../../data-access/rubric-templates.service';
import { RubricTemplatesPageComponent } from './rubric-templates-page.component';

const template = (
  id: string,
  state: RubricVersion['state'],
  version = 1,
  name = 'Institucional',
): RubricVersion => ({ id, family_id: 'f1', version, name, state, revision: 1, dimensions: [] });

describe('RubricTemplatesPageComponent', () => {
  let fixture: ComponentFixture<RubricTemplatesPageComponent>;
  let page: RubricTemplatesPageComponent;
  let templates: FakeResource<Page<RubricVersion> | undefined>;
  let api: { templatesResource: Mock; create: Mock; nextVersion: Mock };
  let navigate: Mock;

  function render(items: RubricVersion[] = [template('t1', 'PUBLISHED')]): HTMLElement {
    templates = fakeResource<Page<RubricVersion> | undefined>({ items });
    api = {
      templatesResource: vi.fn(() => templates),
      create: vi.fn(() => of(template('t9', 'DRAFT'))),
      nextVersion: vi.fn(() => of(template('t2', 'DRAFT', 2))),
    };
    TestBed.configureTestingModule({
      imports: [RubricTemplatesPageComponent],
      providers: [
        provideFakeI18n(),
        provideRouter([]),
        { provide: RubricTemplatesService, useValue: api },
      ],
    });
    navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true) as Mock;
    fixture = TestBed.createComponent(RubricTemplatesPageComponent);
    page = fixture.componentInstance;
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  beforeEach(() => {
    try {
      localStorage.removeItem('tpi.view.admin.rubricTemplates');
    } catch {
      // Storage may be unavailable in the test environment.
    }
  });

  afterEach(() => vi.restoreAllMocks());

  it('lists every version, families together and the newest version first', () => {
    render([
      template('a1', 'SUPERSEDED', 1, 'B'),
      template('a2', 'PUBLISHED', 2, 'B'),
      template('b1', 'DRAFT', 1, 'A'),
    ]);

    expect(page.items().map(item => item.id)).toEqual(['b1', 'a2', 'a1']);
  });

  it('links each card to its editor and offers a new version only for a published one', () => {
    const host = render([template('t1', 'PUBLISHED'), template('t3', 'DRAFT', 2)]);

    expect(
      host.querySelector('a[href="/admin/llm/golden-set/rubric-templates/t1"]'),
    ).not.toBeNull();
    expect(page.actionsOf(template('t1', 'PUBLISHED')).map(item => item.id)).toEqual([
      'next-version',
    ]);
    expect(page.actionsOf(template('t3', 'DRAFT'))).toEqual([]);
  });

  it('creates a draft with the five empty dimensions and opens it', () => {
    render();
    page.setName('  Nueva  ');

    page.create();

    const sent = api.create.mock.calls[0][0] as { name: string; dimensions: { key: string }[] };
    expect(sent.name).toBe('Nueva');
    expect(sent.dimensions.map(dimension => dimension.key)).toEqual([
      'AUTONOMY',
      'CLARITY',
      'PROGRESSION',
      'COMPLIANCE',
      'EFFICIENCY',
    ]);
    expect(navigate).toHaveBeenCalledWith('/admin/llm/golden-set/rubric-templates/t9');
  });

  it('asks for a name before creating', () => {
    render();

    page.create();

    expect(api.create).not.toHaveBeenCalled();
    expect(page.nameError()).toBe('admin.rubricTemplates.create.required');
  });

  it('starts the next version of a published template and opens the new draft', () => {
    render();

    page.onAction(template('t1', 'PUBLISHED'), { id: 'next-version', label: '' });

    expect(api.nextVersion).toHaveBeenCalledWith('t1');
    expect(navigate).toHaveBeenCalledWith('/admin/llm/golden-set/rubric-templates/t2');
  });

  it('explains a 409 on the next version and a 403 on create', () => {
    render();
    api.nextVersion.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 409 })));
    page.onAction(template('t1', 'PUBLISHED'), { id: 'next-version', label: '' });
    expect(page.error()).toBe('admin.rubricTemplates.errors.nextConflict');

    api.create.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 403 })));
    page.setName('Otra');
    page.create();
    expect(page.error()).toBe('admin.rubricTemplates.errors.forbidden');
  });

  it('shows the empty state and the load error with a retry', () => {
    const host = render([]);
    expect(host.textContent).toContain('admin.rubricTemplates.empty');

    templates.value.set(undefined);
    templates.error.set(new HttpErrorResponse({ status: 500 }));
    fixture.detectChanges();
    expect(host.textContent).toContain('admin.rubricTemplates.loadError');
  });

  it('pages six cards and eight rows, remembering the chosen view', () => {
    render(Array.from({ length: 9 }, (_, i) => template(`t${i}`, 'PUBLISHED', i + 1)));

    expect(page.visible()).toHaveLength(6);

    page.setMode('list');

    expect(page.visible()).toHaveLength(8);
    expect(localStorage.getItem('tpi.view.admin.rubricTemplates')).toBe('list');
  });
});
