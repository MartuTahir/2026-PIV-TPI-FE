import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { describe, expect, it, Mock, vi } from 'vitest';

import { provideFakeI18n } from '../../../../../../core/i18n/i18n-testing';
import { ToastService } from '../../../../../../core/services/toast.service';
import {
  DIMENSIONS,
  RubricDimension,
  RubricVersion,
} from '../../../../../course-calibration/data-access/calibration.models';
import {
  FakeResource,
  fakeResource,
} from '../../../09-llm-providers/data-access/fake-resource.testing';
import { RubricTemplatesService } from '../../data-access/rubric-templates.service';
import { RubricTemplateEditorPageComponent } from './rubric-template-editor-page.component';

function dimension(key: (typeof DIMENSIONS)[number], weight: number | null): RubricDimension {
  return {
    key,
    label: null,
    criterion: 'Qué mira',
    weight,
    anchors: {
      low: { behavior: 'bajo', reference_score: 30, example: null },
      medium: { behavior: 'medio', reference_score: 60, example: null },
      high: { behavior: 'alto', reference_score: 90, example: null },
    },
  };
}

function template(state: RubricVersion['state'], weights: (number | null)[]): RubricVersion {
  return {
    id: 't1',
    family_id: 'f1',
    version: 1,
    name: 'Institucional',
    state,
    revision: 3,
    dimensions: DIMENSIONS.map((key, i) => dimension(key, weights[i])),
  };
}

describe('RubricTemplateEditorPageComponent', () => {
  let fixture: ComponentFixture<RubricTemplateEditorPageComponent>;
  let page: RubricTemplateEditorPageComponent;
  let resource: FakeResource<RubricVersion | undefined>;
  let api: { templateResource: Mock; save: Mock; publish: Mock; nextVersion: Mock };
  let toast: { success: Mock; error: Mock };
  let navigate: Mock;

  function render(loaded: RubricVersion): HTMLElement {
    resource = fakeResource<RubricVersion | undefined>(structuredClone(loaded));
    api = {
      templateResource: vi.fn(() => resource),
      save: vi.fn(() => of({ ...loaded, revision: loaded.revision + 1 })),
      publish: vi.fn(() => of(undefined)),
      nextVersion: vi.fn(() => of({ ...loaded, id: 't2', state: 'DRAFT', version: 2 })),
    };
    toast = { success: vi.fn(), error: vi.fn() };
    TestBed.configureTestingModule({
      imports: [RubricTemplateEditorPageComponent],
      providers: [
        provideFakeI18n(),
        provideRouter([]),
        { provide: RubricTemplatesService, useValue: api },
        { provide: ToastService, useValue: toast },
      ],
    });
    navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true) as Mock;
    fixture = TestBed.createComponent(RubricTemplateEditorPageComponent);
    page = fixture.componentInstance;
    fixture.componentRef.setInput('id', 't1');
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('saves the draft with its revision and keeps the new one', () => {
    render(template('DRAFT', [20, 20, 20, 20, 20]));

    page.save();

    expect(api.save).toHaveBeenCalledWith(
      't1',
      3,
      expect.objectContaining({ name: 'Institucional' }),
    );
    expect(page.revision()).toBe(4);
    expect(toast.success).toHaveBeenCalledWith('admin.rubricTemplates.editor.saved');
  });

  it('saves first and then publishes a valid draft', () => {
    render(template('DRAFT', [20, 20, 20, 20, 20]));

    page.publish();

    expect(api.save).toHaveBeenCalled();
    expect(api.publish).toHaveBeenCalledWith('t1');
    expect(toast.success).toHaveBeenCalledWith('admin.rubricTemplates.editor.published');
    expect(navigate).toHaveBeenCalledWith('/admin/llm/golden-set/rubric-templates');
    expect(resource.reload).not.toHaveBeenCalled();
  });

  it('reloads the version when the router refuses to go back to the list', async () => {
    render(template('DRAFT', [20, 20, 20, 20, 20]));
    navigate.mockResolvedValue(false);

    page.publish();
    await Promise.resolve();
    await Promise.resolve();

    expect(resource.reload).toHaveBeenCalled();
  });

  it('does not publish weights that are decimal or do not add up to 100', () => {
    render(template('DRAFT', [20.5, 19.5, 20, 20, 20]));

    page.publish();

    expect(page.errorOf('AUTONOMY.weight')).toBe('courses.calibration.rubricEditor.errors.weight');
    expect(api.save).not.toHaveBeenCalled();

    page.setWeight('AUTONOMY', '20');
    page.setWeight('CLARITY', '10');
    page.publish();

    expect(page.balance()).toEqual({ total: 90, missing: 10, valid: false });
    expect(page.errorOf('AUTONOMY.weight')).toBe(
      'courses.calibration.rubricEditor.balance.missing',
    );
    expect(api.publish).not.toHaveBeenCalled();
  });

  it('a 409 on save says someone saved first and offers to reload', () => {
    render(template('DRAFT', [20, 20, 20, 20, 20]));
    api.save.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 409 })));

    page.save();

    expect(page.stale()).toBe(true);
    page.reload();
    expect(page.stale()).toBe(false);
    expect(resource.reload).toHaveBeenCalled();
  });

  it('a 409 on publish says the version is no longer a draft', () => {
    render(template('DRAFT', [20, 20, 20, 20, 20]));
    api.publish.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 409 })));

    page.publish();

    expect(page.notDraft()).toBe(true);
    expect(page.publishError()).toBe(false);
  });

  it('a published version is read-only and changes by creating the next one', () => {
    const host = render(template('PUBLISHED', [20, 20, 20, 20, 20]));

    expect(page.editable()).toBe(false);
    expect(host.textContent).toContain('admin.rubricTemplates.editor.readOnlyTitle');

    page.createNextVersion();

    expect(api.nextVersion).toHaveBeenCalledWith('t1');
    expect(navigate).toHaveBeenCalledWith('/admin/llm/golden-set/rubric-templates/t2');
  });
});
