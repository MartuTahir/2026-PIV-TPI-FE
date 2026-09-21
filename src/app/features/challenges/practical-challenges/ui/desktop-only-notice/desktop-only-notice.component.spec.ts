import { ComponentFixture, TestBed } from '@angular/core/testing';

import { DesktopOnlyNoticeComponent } from './desktop-only-notice.component';

describe('DesktopOnlyNoticeComponent', () => {
  let fixture: ComponentFixture<DesktopOnlyNoticeComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [DesktopOnlyNoticeComponent] });
    fixture = TestBed.createComponent(DesktopOnlyNoticeComponent);
    fixture.detectChanges();
  });

  it('informs that the section requires a computer', () => {
    expect(fixture.nativeElement.textContent).toContain('computadora');
  });
});
