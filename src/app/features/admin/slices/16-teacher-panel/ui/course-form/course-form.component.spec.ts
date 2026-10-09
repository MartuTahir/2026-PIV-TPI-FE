import { ComponentFixture, TestBed } from '@angular/core/testing';

import {
  COURSE_NOT_PICKED_MESSAGE,
  COURSE_REQUIRED_MESSAGE,
  TeacherPanelCourseFormComponent,
} from './course-form.component';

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

  it('courses_none_offersOnlyTheTypedFieldAndNoWayToAList', () => {
    // GIVEN / WHEN: no courses input
    const element = fixture.nativeElement as HTMLElement;

    // THEN
    expect(fixture.componentInstance.mode()).toBe('typed');
    expect(element.querySelector('generic-select')).toBeNull();
    expect(element.querySelector('.mode-switch')).toBeNull();
  });

  describe('with a list of courses', () => {
    const COURSES = [
      { value: 'CURS-1', label: 'Programación IV · En curso' },
      { value: 'CURS-2', label: 'Programación III · Finalizado' },
    ];

    beforeEach(() => {
      fixture.componentRef.setInput('courses', COURSES);
      fixture.detectChanges();
    });

    const element = (): HTMLElement => fixture.nativeElement as HTMLElement;

    it('courses_given_offersThemInTheKitSelect', () => {
      // GIVEN / WHEN: the courses of beforeEach

      // THEN
      const labels = Array.from(element().querySelectorAll('generic-select option'))
        .filter(option => (option as HTMLOptionElement).value !== '')
        .map(option => option.textContent?.trim());
      expect(fixture.componentInstance.mode()).toBe('list');
      expect(labels).toEqual(['Programación IV · En curso', 'Programación III · Finalizado']);
      expect(element().querySelector('generic-input')).toBeNull();
    });

    it('submit_coursePicked_emitsItsId', () => {
      // GIVEN
      fixture.componentInstance.picked.set('CURS-2');

      // WHEN
      submit();

      // THEN
      expect(selected).toEqual(['CURS-2']);
    });

    it('submit_nothingPicked_asksToPickOneAndEmitsNothing', () => {
      // GIVEN / WHEN
      submit();

      // THEN
      expect(selected).toEqual([]);
      expect(fixture.componentInstance.error()).toBe(COURSE_NOT_PICKED_MESSAGE);
    });

    it('form_optionChosenInTheRealSelect_submitsIt', () => {
      // GIVEN
      const select = element().querySelector<HTMLSelectElement>('generic-select select');
      if (!select) {
        throw new Error('The kit select was not rendered');
      }
      select.value = 'CURS-1';
      select.dispatchEvent(new Event('change'));
      fixture.detectChanges();

      // WHEN
      element().querySelector<HTMLButtonElement>('button[type="submit"]')?.click();

      // THEN
      expect(selected).toEqual(['CURS-1']);
    });

    it('courseId_inTheList_isPickedInTheSelect', () => {
      // GIVEN / WHEN
      fixture.componentRef.setInput('courseId', 'CURS-2');
      fixture.detectChanges();

      // THEN
      expect(fixture.componentInstance.mode()).toBe('list');
      expect(fixture.componentInstance.picked()).toBe('CURS-2');
    });

    it('courseId_notInTheList_showsItInTheTypedField', () => {
      // GIVEN / WHEN: an ADMIN looking at a course that is not theirs
      fixture.componentRef.setInput('courseId', 'OTHER-9');
      fixture.detectChanges();

      // THEN
      expect(fixture.componentInstance.mode()).toBe('typed');
      expect(fixture.componentInstance.draft()).toBe('OTHER-9');
    });

    it('switchMode_fromTheList_typesAnIdentifierAndSubmitsIt', () => {
      // GIVEN
      element().querySelector<HTMLButtonElement>('.mode-switch button')?.click();
      fixture.detectChanges();
      fixture.componentInstance.draft.set(' OTHER-9 ');

      // WHEN
      submit();

      // THEN
      expect(element().querySelector('generic-input')).not.toBeNull();
      expect(selected).toEqual(['OTHER-9']);
    });

    it('switchMode_anyWay_clearsTheErrorAndCanGoBackToTheList', () => {
      // GIVEN
      submit();
      fixture.componentInstance.switchMode();

      // WHEN
      fixture.componentInstance.switchMode();
      fixture.detectChanges();

      // THEN
      expect(fixture.componentInstance.error()).toBe('');
      expect(fixture.componentInstance.mode()).toBe('list');
      expect(element().querySelector('.mode-switch')?.textContent).toContain(
        'Escribir el identificador',
      );
    });

    it('switchButton_isNotASubmit_soItNeverEmits', () => {
      // GIVEN
      const button = element().querySelector<HTMLButtonElement>('.mode-switch button');

      // WHEN
      button?.click();

      // THEN
      expect(button?.getAttribute('type')).toBe('button');
      expect(selected).toEqual([]);
    });
  });

  // --- What the user sees in the real typed field (no courses given, so there is no list), which
  // the specs above read from the signals ---

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;

  const field = (): HTMLInputElement => {
    const input = host().querySelector<HTMLInputElement>('generic-input input');
    if (!input) {
      throw new Error('The kit input was not rendered');
    }
    return input;
  };

  function type(value: string): void {
    field().value = value;
    field().dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  const clickSubmit = (): void => {
    host().querySelector<HTMLButtonElement>('generic-button button')?.click();
    fixture.detectChanges();
  };

  it('form_rendered_namesTheFieldAndTheButton', () => {
    // GIVEN / WHEN: the form as it is first rendered

    // THEN
    expect(host().querySelector('generic-input label')?.textContent?.trim()).toBe('Curso');
    expect(field().placeholder).toBe('Identificador del curso');
    expect(host().querySelector('generic-button button')?.textContent?.trim()).toBe('Ver panel');
    expect(host().textContent).not.toContain(COURSE_REQUIRED_MESSAGE);
  });

  it('form_blankFieldButtonClicked_showsTheMessageAndEmitsNothing', () => {
    // GIVEN
    type('   ');

    // WHEN
    clickSubmit();

    // THEN
    expect(selected).toEqual([]);
    expect(host().textContent).toContain(COURSE_REQUIRED_MESSAGE);
  });

  it('courseId_inputChangesAfterTyping_replacesWhatWasTyped', () => {
    // GIVEN: the user typed a course and did not send it
    fixture.componentRef.setInput('courseId', 'CURS-7');
    fixture.detectChanges();
    type('CURS-DRAFT');

    // WHEN: the route moves to another course
    fixture.componentRef.setInput('courseId', 'CURS-8');
    fixture.detectChanges();

    // THEN: the field follows the course on screen
    expect(field().value).toBe('CURS-8');
  });

  it('submit_sameCourseTwice_emitsEachTime', () => {
    // GIVEN
    type('CURS-1');

    // WHEN
    clickSubmit();
    clickSubmit();

    // THEN: the form keeps no memory of what it already sent
    expect(selected).toEqual(['CURS-1', 'CURS-1']);
  });
});
