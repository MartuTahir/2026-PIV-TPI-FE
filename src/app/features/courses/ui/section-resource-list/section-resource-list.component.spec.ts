import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { CourseContent } from '../../data-access/course-content.models';
import { SectionResourceListComponent } from './section-resource-list.component';

const BASE: CourseContent = {
  id: 'content-1',
  courseCohortId: 'cohort-1',
  courseSectionId: 'section-1',
  type: 'FILE',
  title: 'Guía.pdf',
  externalUrl: null,
  fileName: 'guia.pdf',
  contentType: 'application/pdf',
  size: 2048,
  status: 'READY',
  createdDatetime: '2026-10-10T12:00:00Z',
};

describe('SectionResourceListComponent', () => {
  let fixture: ComponentFixture<SectionResourceListComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [provideSpanishI18n()],
      imports: [SectionResourceListComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(SectionResourceListComponent);
  });

  it('renders files, links and videos assigned to the node', () => {
    fixture.componentRef.setInput('contents', [
      BASE,
      {
        ...BASE,
        id: 'link-1',
        type: 'LINK',
        title: 'Bibliografía',
        externalUrl: 'https://example.test',
      },
      {
        ...BASE,
        id: 'video-1',
        type: 'VIDEO_EXTERNAL',
        title: 'Clase grabada',
        externalUrl: 'https://video.test',
      },
    ]);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Guía.pdf');
    expect(host.textContent).toContain('Bibliografía');
    expect(host.textContent).toContain('Clase grabada');
    expect(host.textContent).not.toContain('Abrir archivo');
    expect(host.querySelectorAll('a').length).toBe(2);
  });

  it('shows a repository by its owner and name and opens it in its viewer', () => {
    fixture.componentRef.setInput('contents', [
      {
        ...BASE,
        id: 'repo-1',
        type: 'GITHUB_REPO',
        title: 'TP final',
        externalUrl: 'https://github.com/utn/tp-final/tree/0123abc',
        fileName: null,
        contentType: null,
        size: null,
        repository: {
          owner: 'utn',
          name: 'tp-final',
          ref: 'main',
          commitSha: '0123abc',
          description: null,
          treeTruncated: false,
        },
      },
    ]);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    let emitted: CourseContent | undefined;
    fixture.componentInstance.openFileRequested.subscribe(content => (emitted = content));

    expect(host.textContent).toContain('Repositorio de GitHub · utn/tp-final');
    expect(host.querySelector('a')).toBeNull();
    host.querySelector<HTMLButtonElement>('button')?.click();
    expect(emitted?.id).toBe('repo-1');
  });

  it('marks a private repository in its second line', () => {
    fixture.componentRef.setInput('contents', [
      {
        ...BASE,
        id: 'repo-2',
        type: 'GITHUB_REPO',
        title: 'TP privado',
        externalUrl: 'https://github.com/utn/tp-privado/tree/0123abc',
        fileName: null,
        contentType: null,
        size: null,
        repository: {
          owner: 'utn',
          name: 'tp-privado',
          ref: 'main',
          commitSha: '0123abc',
          description: null,
          treeTruncated: false,
          visibility: 'PRIVATE',
        },
      },
    ]);
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Repositorio privado de GitHub · utn/tp-privado',
    );
  });

  it('emits a file when its open action is activated', () => {
    fixture.componentRef.setInput('contents', [BASE]);
    fixture.detectChanges();
    let emitted: CourseContent | undefined;
    fixture.componentInstance.openFileRequested.subscribe(content => (emitted = content));

    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('button')?.click();

    expect(emitted).toEqual(BASE);
  });
});
