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

    // A link opens from its own anchor: a plain href that Angular sanitises, a new tab, and the
    // screen-reader note that says so.
    const link = host.querySelector<HTMLAnchorElement>('a[href="https://example.test"]');
    expect(link?.getAttribute('target')).toBe('_blank');
    expect(link?.getAttribute('rel')).toBe('noopener noreferrer');
    expect(link?.getAttribute('href')).toBe('https://example.test');
    expect(link?.querySelector('.sr-only')?.textContent).toContain('pestaña nueva');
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
