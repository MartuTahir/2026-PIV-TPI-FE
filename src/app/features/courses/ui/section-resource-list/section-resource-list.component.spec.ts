import { ComponentFixture, TestBed } from '@angular/core/testing';

import { CourseContent } from '../../data-access/course-content.models';
import { SectionResourceListComponent } from './section-resource-list.component';

const BASE: CourseContent = {
  id: 'content-1',
  course_cohort_id: 'cohort-1',
  course_section_id: 'section-1',
  type: 'FILE',
  title: 'Guía.pdf',
  external_url: null,
  file_name: 'guia.pdf',
  content_type: 'application/pdf',
  size: 2048,
  status: 'READY',
  created_datetime: '2026-10-10T12:00:00Z',
};

describe('SectionResourceListComponent', () => {
  let fixture: ComponentFixture<SectionResourceListComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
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
        external_url: 'https://example.test',
      },
      {
        ...BASE,
        id: 'video-1',
        type: 'VIDEO_EXTERNAL',
        title: 'Clase grabada',
        external_url: 'https://video.test',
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

  it('emits a file when its open action is activated', () => {
    fixture.componentRef.setInput('contents', [BASE]);
    fixture.detectChanges();
    let emitted: CourseContent | undefined;
    fixture.componentInstance.openFileRequested.subscribe(content => (emitted = content));

    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('button')?.click();

    expect(emitted).toEqual(BASE);
  });
});
