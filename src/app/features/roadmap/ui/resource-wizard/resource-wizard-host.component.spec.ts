import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { ToastService } from '../../../../core/services/toast.service';
import { CourseContentService } from '../../../courses/data-access/course-content.service';
import { CourseHtmlPageService } from '../../../courses/data-access/course-html-page.service';
import type { Activity, Section } from '../../data-access/roadmap/roadmap.models';
import { RoadmapStore } from '../../data-access/roadmap/roadmap.store';
import { ResourceWizardHostComponent } from './resource-wizard-host.component';
import {
  emptyResourceDraft,
  type ResourceDraft,
  type WizardSubmission,
} from './resource-wizard.state';

type AddCallback = (created: unknown) => void;
type AddError = (error: unknown) => void;

const UNIT_ID = 'unit-1';

function node(id: string): Activity {
  return { id, name: `Nodo ${id}`, type: 'theory', isMandatory: true } as Activity;
}

const unit: Section = {
  id: UNIT_ID,
  name: 'Unidad 1',
  xpThreshold: 0,
  order: 1,
  activities: [node('a'), node('b')],
};

/** The arguments of the n-th call of a mocked service. */
function callArgs(spy: { mock: { calls: unknown[][] } }, index: number): unknown[] {
  return spy.mock.calls[index] ?? [];
}

function linkDraft(overrides: Partial<ResourceDraft> = {}): ResourceDraft {
  return {
    ...emptyResourceDraft(),
    kind: 'link',
    title: 'Guía de SQL',
    linkUrl: 'https://example.com/sql',
    ...overrides,
  };
}

function submission(overrides: Partial<WizardSubmission> = {}): WizardSubmission {
  return {
    draft: linkDraft(),
    availability: { kind: 'always', from: '', to: '' },
    requirement: { kind: 'order', picked: [] },
    ...overrides,
  };
}

describe('ResourceWizardHostComponent', () => {
  let addActivityAt: ReturnType<typeof vi.fn>;
  let publishContent: ReturnType<typeof vi.fn>;
  let deleteContent: ReturnType<typeof vi.fn>;
  let publishPage: ReturnType<typeof vi.fn>;
  let show: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    // The store answers as the roadmap does: the node is created and the reload is awaited.
    addActivityAt = vi.fn((_sectionId: string, _dto: unknown, _pos: unknown, ok: AddCallback) =>
      ok({ id: 'new-node' }),
    );
    publishContent = vi.fn((): Observable<{ id: string }> => of({ id: 'content-1' }));
    deleteContent = vi.fn(() => of(undefined));
    publishPage = vi.fn((): Observable<{ id: string }> => of({ id: 'page-1' }));
    show = vi.fn();

    const store = {
      sections: signal([unit]),
      sectionById: (id: string): Section | undefined => (id === UNIT_ID ? unit : undefined),
      courseCohortId: (): string => 'cohort-1',
      addActivityAt,
      failureMessage: (error: unknown, fallback: string): string =>
        error instanceof Error ? error.message : fallback,
    };

    await TestBed.configureTestingModule({
      imports: [ResourceWizardHostComponent],
      providers: [
        provideFakeI18n(),
        { provide: RoadmapStore, useValue: store },
        { provide: CourseContentService, useValue: { publish: publishContent, deleteContent } },
        { provide: CourseHtmlPageService, useValue: { publish: publishPage } },
        { provide: ToastService, useValue: { show } },
      ],
    }).compileComponents();
  });

  afterEach(() => vi.restoreAllMocks());

  function create(): ComponentFixture<ResourceWizardHostComponent> {
    const fixture = TestBed.createComponent(ResourceWizardHostComponent);
    fixture.componentRef.setInput('unitId', UNIT_ID);
    fixture.detectChanges();
    return fixture;
  }

  interface HostHandle {
    onSubmitted(value: WizardSubmission): void;
    requestClose(): void;
    confirmLeave(): void;
    errorMessage: () => string;
    busy: () => boolean;
    leaveConfirmation: () => boolean;
  }

  /** The protected members are read the way the template reads them. */
  function host(fixture: ComponentFixture<ResourceWizardHostComponent>): HostHandle {
    return fixture.componentInstance as unknown as {
      onSubmitted(value: WizardSubmission): void;
      requestClose(): void;
      confirmLeave(): void;
      errorMessage: () => string;
      busy: () => boolean;
      leaveConfirmation: () => boolean;
    };
  }

  it('publishes the link in Courses and adds its reading at the end of the unit, with its rule', () => {
    const fixture = create();
    const finished = vi.fn();
    fixture.componentInstance.finished.subscribe(finished);

    host(fixture).onSubmitted(submission());

    expect(publishContent).toHaveBeenCalledWith(
      'cohort-1',
      { type: 'LINK', title: 'Guía de SQL', url: 'https://example.com/sql' },
      undefined,
    );
    expect(addActivityAt).toHaveBeenCalledTimes(1);
    const [sectionId, dto, position, , , rule, options] = callArgs(addActivityAt, 0);
    expect(sectionId).toBe(UNIT_ID);
    expect(position).toBe('__end');
    expect(dto).toMatchObject({
      name: 'Guía de SQL',
      type: 'theory',
      isMandatory: true,
      contentId: 'content-1',
      resourceUrl: 'https://example.com/sql',
    });
    // «Seguir el orden de la unidad»: the last resource of the unit before the new one.
    expect(rule).toEqual({ op: 'AND', operands: [{ elementId: 'b' }] });
    expect(options).toEqual({ silent: true, awaitReload: true });
    expect(finished).toHaveBeenCalledTimes(1);
    expect(show).toHaveBeenCalledWith('success', expect.any(String), undefined, 3000);
  });

  it('publishes an HTML text as a page and a Markdown text as a .md file', () => {
    const fixture = create();

    host(fixture).onSubmitted(
      submission({
        draft: linkDraft({
          kind: 'text',
          textFormat: 'html',
          html: '<p>Hola</p><script>x</script>',
        }),
      }),
    );
    expect(publishPage).toHaveBeenCalledWith(
      'cohort-1',
      undefined,
      'Guía de SQL',
      expect.not.stringContaining('<script'),
    );

    host(fixture).onSubmitted(
      submission({
        draft: linkDraft({ kind: 'text', textFormat: 'markdown', markdown: '# Hola' }),
      }),
    );
    const [, draft] = callArgs(publishContent, 0) as [unknown, { type: string; file: File }];
    expect(draft.type).toBe('FILE');
    expect(draft.file.name).toBe('Guía de SQL.md');
  });

  it('keeps the requirement that was picked and the availability window on the node', () => {
    const fixture = create();

    host(fixture).onSubmitted(
      submission({
        availability: { kind: 'range', from: '2026-11-18', to: '2026-11-30' },
        requirement: { kind: 'pick', picked: ['a'] },
      }),
    );

    const [, dto, , , , rule] = callArgs(addActivityAt, 0);
    expect(rule).toEqual({ op: 'AND', operands: [{ elementId: 'a' }] });
    expect(dto).toHaveProperty('availableFrom');
    expect(dto).toHaveProperty('availableUntil');
  });

  it('shows the error of the content and does not add the node when the upload fails', () => {
    publishContent.mockReturnValueOnce(throwError(() => new Error('sin cuota')));
    const fixture = create();

    host(fixture).onSubmitted(submission());

    expect(addActivityAt).not.toHaveBeenCalled();
    expect(host(fixture).errorMessage()).toContain('resourceWizard.errors.contentFailed');
    expect(host(fixture).busy()).toBe(false);
  });

  it('retries the node without uploading the content again when only the node failed', () => {
    addActivityAt.mockImplementationOnce((_s, _d, _p, _ok, error: AddError) =>
      error(new Error('sin conexión')),
    );
    const fixture = create();
    const finished = vi.fn();
    fixture.componentInstance.finished.subscribe(finished);

    host(fixture).onSubmitted(submission());
    expect(host(fixture).errorMessage()).toContain('resourceWizard.errors.nodeFailed');
    expect(finished).not.toHaveBeenCalled();

    host(fixture).onSubmitted(submission());

    expect(publishContent).toHaveBeenCalledTimes(1);
    expect(addActivityAt).toHaveBeenCalledTimes(2);
    const [, retried] = callArgs(addActivityAt, 1);
    expect(retried).toMatchObject({ contentId: 'content-1' });
    expect(finished).toHaveBeenCalledTimes(1);
    expect(host(fixture).errorMessage()).toBe('');
  });

  it('uploads again when the teacher changed the content before retrying', () => {
    addActivityAt.mockImplementationOnce((_s, _d, _p, _ok, error: AddError) =>
      error(new Error('sin conexión')),
    );
    const fixture = create();

    host(fixture).onSubmitted(submission());
    host(fixture).onSubmitted(
      submission({ draft: linkDraft({ linkUrl: 'https://example.com/otra' }) }),
    );

    expect(publishContent).toHaveBeenCalledTimes(2);
  });

  it('closes at once when nothing was written, and asks first when a try left content behind', () => {
    const fixture = create();
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);

    host(fixture).requestClose();
    expect(closed).toHaveBeenCalledTimes(1);

    addActivityAt.mockImplementationOnce((_s, _d, _p, _ok, error: AddError) =>
      error(new Error('sin conexión')),
    );
    host(fixture).onSubmitted(submission());
    host(fixture).requestClose();
    expect(host(fixture).leaveConfirmation()).toBe(true);
    expect(closed).toHaveBeenCalledTimes(1);

    host(fixture).confirmLeave();
    expect(deleteContent).toHaveBeenCalledWith('content-1', { quiet: true });
    expect(closed).toHaveBeenCalledTimes(2);
  });
});
