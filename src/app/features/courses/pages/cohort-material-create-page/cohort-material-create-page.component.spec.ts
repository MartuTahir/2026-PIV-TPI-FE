import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { CourseContent, CourseContentDraft } from '../../data-access/course-content.models';
import { CourseContentService } from '../../data-access/course-content.service';
import { CohortMaterialCreatePageComponent } from './cohort-material-create-page.component';

describe('CohortMaterialCreatePageComponent', () => {
  let fixture: ComponentFixture<CohortMaterialCreatePageComponent>;
  let component: CohortMaterialCreatePageComponent;
  const publish =
    vi.fn<(cohortId: string, draft: CourseContentDraft) => Observable<CourseContent>>();

  beforeEach(async () => {
    publish.mockReset();
    await TestBed.configureTestingModule({
      imports: [CohortMaterialCreatePageComponent],
      providers: [
        provideSpanishI18n(),
        provideRouter([]),
        { provide: CourseContentService, useValue: { publish } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(CohortMaterialCreatePageComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('cohortId', 'cohort-1');
    fixture.detectChanges();
    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
  });

  function typeSomething(): void {
    const host = fixture.nativeElement as HTMLElement;
    host.dispatchEvent(new Event('input', { bubbles: true }));
  }

  it('leaves at once while nothing was typed', () => {
    expect(component.canLeave()).toBe(true);
  });

  it('asks before leaving with something typed, and stays when the teacher says so', async () => {
    typeSomething();

    const stay = component.canLeave();
    expect(component.leaveConfirmOpen()).toBe(true);
    component.decideLeave(false);
    await expect(stay).resolves.toBe(false);

    const leave = component.canLeave();
    component.decideLeave(true);
    await expect(leave).resolves.toBe(true);
  });

  it('keeps asking after a failed publication, and leaves without asking once it is published', () => {
    typeSomething();
    publish.mockReturnValueOnce(throwError(() => new Error('POST failed')));
    component.publishExternal({
      type: 'LINK',
      title: 'Guía',
      externalUrl: 'https://angular.dev',
    });
    expect(component.requestError()).not.toBe('');
    expect(component.canLeave()).not.toBe(true);
    component.decideLeave(false);

    publish.mockReturnValueOnce(of({ id: 'content-1' } as CourseContent));
    component.publishExternal({
      type: 'LINK',
      title: 'Guía',
      externalUrl: 'https://angular.dev',
    });
    expect(component.canLeave()).toBe(true);
  });
});
