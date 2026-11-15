import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';
import { type Mock, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { ToastService } from '../../../../../core/services/toast.service';
import { CourseContent } from '../../../../courses/data-access/course-content.models';
import { CourseContentService } from '../../../../courses/data-access/course-content.service';
import { SectionResource } from '../section-resource';
import { ContentDetailsDialogComponent } from './content-details-dialog.component';

const RESOURCE: SectionResource = {
  id: 'k1',
  title: 'Apunte',
  kind: 'FILE',
  icon: 'pdf',
  detail: 'Archivo · 1 MB',
  url: null,
};

const SAVED_CONTENT = {
  id: 'k1',
  title: 'Apunte',
  description: 'Leer antes',
  rowVersion: 3,
} as CourseContent;

interface Setup {
  readonly fixture: ComponentFixture<ContentDetailsDialogComponent>;
  readonly component: ContentDetailsDialogComponent;
  readonly contents: {
    readonly getContent: Mock<() => Observable<CourseContent>>;
    readonly updateContent: Mock<
      (id: string, request: unknown, rowVersion: number) => Observable<CourseContent>
    >;
  };
  readonly toast: { readonly success: Mock };
  readonly saved: Mock;
  readonly closed: Mock;
}

/** Protected members the template uses, reachable in tests through a cast. */
interface Inner {
  title: { set(value: string): void };
  description: { set(value: string): void };
  error(): string;
  changed(): boolean;
}

function setup(): Setup {
  const contents = {
    getContent: vi.fn((): Observable<CourseContent> => of(SAVED_CONTENT)),
    updateContent: vi.fn(
      (_id: string, request: unknown, _rowVersion: number): Observable<CourseContent> =>
        of({ ...SAVED_CONTENT, ...(request as object), rowVersion: 4 }),
    ),
  };
  const toast = { success: vi.fn() };
  TestBed.configureTestingModule({
    imports: [ContentDetailsDialogComponent],
    providers: [
      provideSpanishI18n(),
      { provide: CourseContentService, useValue: contents },
      { provide: ToastService, useValue: toast },
    ],
  });
  const fixture = TestBed.createComponent(ContentDetailsDialogComponent);
  fixture.componentRef.setInput('resource', RESOURCE);
  fixture.detectChanges();
  const component = fixture.componentInstance;
  const saved = vi.fn();
  const closed = vi.fn();
  component.saved.subscribe(saved);
  component.closed.subscribe(closed);
  return { fixture, component, contents, toast, saved, closed };
}

function inner(component: ContentDetailsDialogComponent): Inner {
  return component as unknown as Inner;
}

describe('ContentDetailsDialogComponent', () => {
  it('reads the content and keeps save disabled until something changes', () => {
    const { component, contents } = setup();

    expect(contents.getContent).toHaveBeenCalledTimes(1);
    expect(inner(component).changed()).toBe(false);

    inner(component).description.set('Leer antes ');
    expect(inner(component).changed()).toBe(false);

    inner(component).title.set('Apunte 2');
    expect(inner(component).changed()).toBe(true);
  });

  it('sends only what changed with the revision it read, and tells the page', () => {
    const { component, contents, toast, saved } = setup();

    inner(component).title.set('Apunte final');
    component.save();

    expect(contents.updateContent).toHaveBeenCalledWith('k1', { title: 'Apunte final' }, 3);
    expect(toast.success).toHaveBeenCalledTimes(1);
    expect(saved).toHaveBeenCalledTimes(1);
  });

  it('does not save an empty title', () => {
    const { component, contents, saved } = setup();

    inner(component).title.set('   ');
    component.save();

    expect(contents.updateContent).not.toHaveBeenCalled();
    expect(saved).not.toHaveBeenCalled();
  });

  it('on a conflict reads the revision again, keeps the draft and asks to save once more', () => {
    const { component, contents, saved } = setup();
    contents.updateContent.mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 409 })),
    );
    contents.getContent.mockReturnValueOnce(of({ ...SAVED_CONTENT, rowVersion: 7 }));

    inner(component).description.set('Mi nota');
    component.save();

    expect(contents.getContent).toHaveBeenCalledTimes(2);
    expect(inner(component).error()).not.toBe('');
    expect(saved).not.toHaveBeenCalled();

    component.save();
    expect(contents.updateContent).toHaveBeenLastCalledWith('k1', { description: 'Mi nota' }, 7);
    expect(saved).toHaveBeenCalledTimes(1);
  });

  it('closes without saving', () => {
    const { component, closed } = setup();

    component.close();

    expect(closed).toHaveBeenCalledTimes(1);
  });
});
