import { ComponentFixture, TestBed } from '@angular/core/testing';

import { COURSE_REQUIRED_MESSAGE, TeacherPanelCourseFormComponent } from './course-form.component';

describe('TeacherPanelCourseFormComponent', () => {
  let fixture: ComponentFixture<TeacherPanelCourseFormComponent>;
  let selected: string[];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TeacherPanelCourseFormComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(TeacherPanelCourseFormComponent);
    selected = [];
    fixture.componentInstance.courseSelected.subscribe(course => selected.push(course));
    fixture.detectChanges();
  });

  const submit = (): void => fixture.componentInstance.submit(new Event('submit'));

  it('submit_courseTyped_emitsTheTrimmedCourse', () => {
    // GIVEN
    fixture.componentInstance.draft.set('  CURS-1  ');

    // WHEN
    submit();

    // THEN
    expect(selected).toEqual(['CURS-1']);
    expect(fixture.componentInstance.error()).toBe('');
  });

  it('submit_blankCourse_asksForOneAndEmitsNothing', () => {
    // GIVEN
    fixture.componentInstance.draft.set('   ');

    // WHEN
    submit();

    // THEN
    expect(selected).toEqual([]);
    expect(fixture.componentInstance.error()).toBe(COURSE_REQUIRED_MESSAGE);
  });

  it('submit_afterAnError_clearsTheErrorOnceACourseIsTyped', () => {
    // GIVEN
    submit();
    fixture.componentInstance.draft.set('CURS-2');

    // WHEN
    submit();

    // THEN
    expect(fixture.componentInstance.error()).toBe('');
    expect(selected).toEqual(['CURS-2']);
  });

  it('submit_anyCase_preventsTheNativeFormSubmission', () => {
    // GIVEN
    const event = new Event('submit', { cancelable: true });

    // WHEN
    fixture.componentInstance.submit(event);

    // THEN: the browser must not reload the page
    expect(event.defaultPrevented).toBe(true);
  });

  it('courseId_input_prefillsTheField', () => {
    // GIVEN / WHEN
    fixture.componentRef.setInput('courseId', 'CURS-7');
    fixture.detectChanges();

    // THEN
    expect(fixture.componentInstance.draft()).toBe('CURS-7');
  });

  it('courseId_inputChanges_followsTheNewCourse', () => {
    // GIVEN
    fixture.componentRef.setInput('courseId', 'CURS-7');
    fixture.detectChanges();

    // WHEN
    fixture.componentRef.setInput('courseId', 'CURS-8');
    fixture.detectChanges();

    // THEN
    expect(fixture.componentInstance.draft()).toBe('CURS-8');
  });

  it('form_buttonClicked_submitsThroughTheRealDom', () => {
    // GIVEN: the course typed in the real input of the kit
    const element = fixture.nativeElement as HTMLElement;
    const input = element.querySelector<HTMLInputElement>('generic-input input');
    if (!input) {
      throw new Error('The kit input was not rendered');
    }
    input.value = 'CURS-DOM';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    // WHEN: the submit button is clicked
    element.querySelector<HTMLButtonElement>('generic-button button')?.click();

    // THEN
    expect(selected).toEqual(['CURS-DOM']);
  });

  it('form_enterPressedInTheField_submitsTheForm', () => {
    // GIVEN
    const element = fixture.nativeElement as HTMLElement;
    fixture.componentInstance.draft.set('CURS-ENTER');
    fixture.detectChanges();

    // WHEN: a native form submit is what Enter triggers
    element.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true }));

    // THEN
    expect(selected).toEqual(['CURS-ENTER']);
  });
});
