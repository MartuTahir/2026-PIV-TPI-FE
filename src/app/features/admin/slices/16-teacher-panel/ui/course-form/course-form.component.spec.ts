import { ComponentFixture, TestBed } from '@angular/core/testing';

import { vi } from 'vitest';

import {
  COURSE_APPLY_DELAY_MS,
  COURSE_REQUIRED_MESSAGE,
  COURSE_TYPED_HINT,
  TeacherPanelCourseFormComponent,
} from './course-form.component';

const COURSE_UUID = '3f2b8c1e-5d4a-4b7e-9c10-2a6d8e4f1b73';
const OTHER_UUID = '9a1c7e52-0b3d-4f68-8e2a-5c4d7b1f3a90';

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

  /** What Enter does in the typed field: a native submit of the form. */
  const submit = (): void => fixture.componentInstance.submit(new Event('submit'));

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;

  const field = (): HTMLInputElement => {
    const input = host().querySelector<HTMLInputElement>('generic-input input');
    if (!input) {
      throw new Error('The kit input was not rendered');
    }
    return input;
  };

  /** Types into the real input of the kit, as the user does. */
  function type(value: string): void {
    field().value = value;
    field().dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  it('submit_courseTyped_emitsTheTrimmedCourse', () => {
    // GIVEN a course typed with spaces around it
    fixture.componentInstance.draft.set('  CURS-1  ');

    // WHEN Enter sends the form
    submit();

    // THEN
    expect(selected).toEqual(['CURS-1']);
    expect(fixture.componentInstance.error()).toBe('');
  });

  it('submit_blankCourse_asksForOneAndEmitsNothing', () => {
    // GIVEN a field with only spaces
    fixture.componentInstance.draft.set('   ');

    // WHEN Enter sends the form
    submit();

    // THEN
    expect(selected).toEqual([]);
    expect(fixture.componentInstance.error()).toBe(COURSE_REQUIRED_MESSAGE);
  });

  it('submit_afterAnError_clearsTheErrorOnceACourseIsTyped', () => {
    // GIVEN an empty field that was sent, and then a course typed
    submit();
    fixture.componentInstance.draft.set('CURS-2');

    // WHEN Enter sends it again
    submit();

    // THEN
    expect(fixture.componentInstance.error()).toBe('');
    expect(selected).toEqual(['CURS-2']);
  });

  it('submit_anyCase_preventsTheNativeFormSubmission', () => {
    // GIVEN a native submit event that can be cancelled
    const event = new Event('submit', { cancelable: true });

    // WHEN the form handles it
    fixture.componentInstance.submit(event);

    // THEN the browser must not reload the page
    expect(event.defaultPrevented).toBe(true);
  });

  it('courseId_input_prefillsTheField', () => {
    // GIVEN the course on screen comes from the route
    // WHEN the input arrives
    fixture.componentRef.setInput('courseId', 'CURS-7');
    fixture.detectChanges();

    // THEN
    expect(fixture.componentInstance.draft()).toBe('CURS-7');
  });

  it('courseId_inputChanges_followsTheNewCourse', () => {
    // GIVEN a course on screen
    fixture.componentRef.setInput('courseId', 'CURS-7');
    fixture.detectChanges();

    // WHEN the route moves to another one
    fixture.componentRef.setInput('courseId', 'CURS-8');
    fixture.detectChanges();

    // THEN
    expect(fixture.componentInstance.draft()).toBe('CURS-8');
  });

  it('form_enterPressedInTheField_submitsTheForm', () => {
    // GIVEN a course typed in the field
    fixture.componentInstance.draft.set('CURS-ENTER');
    fixture.detectChanges();

    // WHEN a native form submit is what Enter triggers
    host()
      .querySelector('form')
      ?.dispatchEvent(new Event('submit', { cancelable: true }));

    // THEN
    expect(selected).toEqual(['CURS-ENTER']);
  });

  it('courses_none_offersOnlyTheTypedFieldAndNoWayToAList', () => {
    // GIVEN the form without a list of courses
    // WHEN it is rendered
    // THEN there is only the typed field and no way to switch to a list
    expect(fixture.componentInstance.mode()).toBe('typed');
    expect(host().querySelector('generic-select')).toBeNull();
    expect(host().querySelector('.mode-switch')).toBeNull();
  });

  describe('a typed identifier opens its panel by itself', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('typing_aCompleteIdentifier_opensItOnceTheTypingPauses', () => {
      // GIVEN a complete identifier typed in the field
      type(COURSE_UUID);

      // WHEN the pause is shorter, and then complete
      vi.advanceTimersByTime(COURSE_APPLY_DELAY_MS - 1);
      const beforeThePause = [...selected];
      vi.advanceTimersByTime(1);

      // THEN it waits for the pause and then asks for the course once
      expect(beforeThePause).toEqual([]);
      expect(selected).toEqual([COURSE_UUID]);
    });

    it('typing_moreBeforeThePause_startsTheWaitAgain', () => {
      // GIVEN a complete identifier that is replaced before the pause ends
      type(COURSE_UUID);
      vi.advanceTimersByTime(COURSE_APPLY_DELAY_MS - 200);
      type(OTHER_UUID);

      // WHEN the time of the first one would have passed
      vi.advanceTimersByTime(COURSE_APPLY_DELAY_MS - 200);
      const afterTheFirst = [...selected];
      vi.advanceTimersByTime(200);

      // THEN only the last identifier is asked for, once
      expect(afterTheFirst).toEqual([]);
      expect(selected).toEqual([OTHER_UUID]);
    });

    it('typing_aHalfWrittenIdentifier_asksForNothing', () => {
      // GIVEN an identifier that is still being typed
      type(COURSE_UUID.slice(0, 20));

      // WHEN a long time passes
      vi.advanceTimersByTime(COURSE_APPLY_DELAY_MS * 10);

      // THEN no panel is asked for: it would answer 404
      expect(selected).toEqual([]);
    });

    it('typing_somethingThatIsNotAnIdentifier_waitsForEnter', () => {
      // GIVEN text that does not look like a course identifier
      type('CURS-1');

      // WHEN a long time passes
      vi.advanceTimersByTime(COURSE_APPLY_DELAY_MS * 10);
      const afterTheWait = [...selected];
      submit();

      // THEN only Enter asks for it
      expect(afterTheWait).toEqual([]);
      expect(selected).toEqual(['CURS-1']);
    });

    it('typing_theCourseAlreadyOnScreen_asksForNothing', () => {
      // GIVEN the panel of that course is already open
      fixture.componentRef.setInput('courseId', COURSE_UUID);
      fixture.detectChanges();

      // WHEN the pause passes with its identifier in the field
      vi.advanceTimersByTime(COURSE_APPLY_DELAY_MS * 10);

      // THEN it is not asked for again
      expect(fixture.componentInstance.draft()).toBe(COURSE_UUID);
      expect(selected).toEqual([]);
    });

    it('typing_thenClearingTheField_asksForNothing', () => {
      // GIVEN a complete identifier that is erased before the pause ends
      type(COURSE_UUID);
      type('');

      // WHEN a long time passes
      vi.advanceTimersByTime(COURSE_APPLY_DELAY_MS * 10);

      // THEN
      expect(selected).toEqual([]);
    });

    it('enter_beforeThePause_sendsTheCourseOnlyOnce', () => {
      // GIVEN a complete identifier that Enter sends before the pause ends
      type(COURSE_UUID);
      submit();

      // WHEN the pause passes
      vi.advanceTimersByTime(COURSE_APPLY_DELAY_MS * 10);

      // THEN the pause does not send it a second time
      expect(selected).toEqual([COURSE_UUID]);
    });

    it('destroy_beforeThePause_asksForNothing', () => {
      // GIVEN a complete identifier typed and the form closed before the pause ends
      type(COURSE_UUID);
      fixture.destroy();

      // WHEN the pause passes
      vi.advanceTimersByTime(COURSE_APPLY_DELAY_MS * 10);

      // THEN a form that is gone does not open a panel
      expect(selected).toEqual([]);
    });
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

    const choose = (value: string): void => {
      const select = host().querySelector<HTMLSelectElement>('generic-select select');
      if (!select) {
        throw new Error('The kit select was not rendered');
      }
      select.value = value;
      select.dispatchEvent(new Event('change'));
      fixture.detectChanges();
    };

    it('courses_given_offersThemInTheKitSelect', () => {
      // GIVEN the courses of beforeEach
      // WHEN the form renders them
      const labels = Array.from(host().querySelectorAll('generic-select option'))
        .filter(option => (option as HTMLOptionElement).value !== '')
        .map(option => option.textContent?.trim());

      // THEN
      expect(fixture.componentInstance.mode()).toBe('list');
      expect(labels).toEqual(['Programación IV · En curso', 'Programación III · Finalizado']);
      expect(host().querySelector('generic-input')).toBeNull();
    });

    it('courses_given_theSelectSaysThatChoosingOpensThePanel', () => {
      // GIVEN the courses of beforeEach, in the kit select
      // WHEN the user reads what is under it
      const hint = host().querySelector('generic-select .tpi-hint');

      // THEN it says, before choosing, that the panel opens by itself (WCAG 3.2.2)
      expect(hint?.textContent?.trim()).toBe('El panel se abre al elegir el curso.');
    });

    it('switchMode_fromTheTypedField_offersTheListWithoutCallingItTheUsersOwn', () => {
      // GIVEN the user moved to the typed field of a form that has a list
      fixture.componentInstance.switchMode();
      fixture.detectChanges();

      // WHEN the button to go back is read
      const label = host().querySelector('.mode-switch')?.textContent?.trim();

      // THEN it does not say "mis cursos": the list of an ADMIN holds every cohort
      expect(label).toBe('Elegir de la lista');
    });

    it('courses_given_askForACourseWithoutSayingItIsTheUsersOwn', () => {
      // GIVEN the courses of beforeEach: an ADMIN is listed every cohort of T02, not only their own
      // WHEN the select shows its placeholder
      const placeholder = host().querySelector('generic-select option[value=""]');

      // THEN it does not say the courses are the user's own
      expect(placeholder?.textContent?.trim()).toBe('Elegí un curso');
    });

    describe('a course picked in the list opens its panel once the picks pause', () => {
      beforeEach(() => {
        vi.useFakeTimers();
      });

      afterEach(() => {
        vi.useRealTimers();
      });

      it('select_courseChosen_opensItOnceThePicksPauseWithNoButtonToConfirm', () => {
        // GIVEN the list of courses
        // WHEN the user chooses one in the real select, and the pause is shorter, and then complete
        choose('CURS-1');
        vi.advanceTimersByTime(COURSE_APPLY_DELAY_MS - 1);
        const beforeThePause = [...selected];
        vi.advanceTimersByTime(1);

        // THEN it waits for the pause and then asks for the course once, with no button to confirm
        expect(beforeThePause).toEqual([]);
        expect(selected).toEqual(['CURS-1']);
        expect(host().querySelector('button[type="submit"]')).toBeNull();
      });

      it('select_severalChangesInARow_asksOnlyForTheLastOneOnce', () => {
        // GIVEN the keyboard walks the closed select, one change per arrow, each before the pause
        choose('CURS-1');
        vi.advanceTimersByTime(COURSE_APPLY_DELAY_MS - 200);
        choose('CURS-2');
        vi.advanceTimersByTime(COURSE_APPLY_DELAY_MS - 200);
        choose('CURS-1');

        // WHEN the time of the first ones would have passed, and then the pause of the last
        vi.advanceTimersByTime(COURSE_APPLY_DELAY_MS - 200);
        const afterTheFirstOnes = [...selected];
        vi.advanceTimersByTime(200);

        // THEN the courses it went through are not asked for: only where it stopped, once
        expect(afterTheFirstOnes).toEqual([]);
        expect(selected).toEqual(['CURS-1']);
      });

      it('select_anotherCourseAfterOneOpened_opensEachOne', () => {
        // GIVEN a course that was opened after its pause
        choose('CURS-1');
        vi.advanceTimersByTime(COURSE_APPLY_DELAY_MS);

        // WHEN the user picks another one
        choose('CURS-2');
        vi.advanceTimersByTime(COURSE_APPLY_DELAY_MS);

        // THEN the wait starts again for each pick
        expect(selected).toEqual(['CURS-1', 'CURS-2']);
      });

      it('select_backToTheCourseAlreadyOnScreen_asksForNothing', () => {
        // GIVEN the panel of CURS-1 is on screen
        fixture.componentRef.setInput('courseId', 'CURS-1');
        fixture.detectChanges();

        // WHEN the arrows go to another course and come back before the pause ends
        choose('CURS-2');
        vi.advanceTimersByTime(COURSE_APPLY_DELAY_MS - 200);
        choose('CURS-1');
        vi.advanceTimersByTime(COURSE_APPLY_DELAY_MS * 2);

        // THEN the course that is already open is not asked for again
        expect(selected).toEqual([]);
      });

      it('select_courseChosenThenTheFormClosed_asksForNothing', () => {
        // GIVEN a course picked and the form closed before the pause ends
        choose('CURS-1');
        fixture.destroy();

        // WHEN the pause passes
        vi.advanceTimersByTime(COURSE_APPLY_DELAY_MS * 10);

        // THEN a form that is gone does not open a panel
        expect(selected).toEqual([]);
      });

      it('select_courseChosenThenTheTypedFieldIsOffered_asksForNothing', () => {
        // GIVEN a course picked, and the user moves to the typed field before the pause ends
        choose('CURS-1');
        fixture.componentInstance.switchMode();
        fixture.detectChanges();

        // WHEN the pause passes
        vi.advanceTimersByTime(COURSE_APPLY_DELAY_MS * 10);

        // THEN the pick that was left behind is not opened
        expect(selected).toEqual([]);
      });

      it('select_courseChosenThenTheRouteMovesAway_asksForNothing', () => {
        // GIVEN a course picked, and the route moves to another one before the pause ends
        choose('CURS-1');
        fixture.componentRef.setInput('courseId', 'OTHER-9');
        fixture.detectChanges();

        // WHEN the pause passes
        vi.advanceTimersByTime(COURSE_APPLY_DELAY_MS * 10);

        // THEN the pick that was overtaken is not opened
        expect(selected).toEqual([]);
      });
    });

    it('select_courseChosen_isTheOneThePanelShows', () => {
      // GIVEN the list of courses
      // WHEN the user chooses the second one
      choose('CURS-2');

      // THEN the select keeps it picked
      expect(fixture.componentInstance.picked()).toBe('CURS-2');
    });

    it('select_theRouteMovesToACourseOfTheList_asksForNothing', () => {
      // GIVEN the list of courses
      // WHEN the route, not the user, brings the form to one of them
      fixture.componentRef.setInput('courseId', 'CURS-2');
      fixture.detectChanges();

      // THEN the select shows it and nothing is sent again
      expect(fixture.componentInstance.picked()).toBe('CURS-2');
      expect(selected).toEqual([]);
    });

    it('courseId_inTheList_isPickedInTheSelect', () => {
      // GIVEN the list of courses
      // WHEN the course on screen is one of them
      fixture.componentRef.setInput('courseId', 'CURS-2');
      fixture.detectChanges();

      // THEN
      expect(fixture.componentInstance.mode()).toBe('list');
      expect(fixture.componentInstance.picked()).toBe('CURS-2');
    });

    it('courseId_notInTheList_showsItInTheTypedField', () => {
      // GIVEN the list of courses
      // WHEN an ADMIN looks at a course that is not theirs
      fixture.componentRef.setInput('courseId', 'OTHER-9');
      fixture.detectChanges();

      // THEN
      expect(fixture.componentInstance.mode()).toBe('typed');
      expect(fixture.componentInstance.draft()).toBe('OTHER-9');
    });

    it('switchMode_fromTheList_typesAnIdentifierAndSubmitsIt', () => {
      // GIVEN the user moves from the list to the typed field and writes an identifier
      host().querySelector<HTMLButtonElement>('.mode-switch button')?.click();
      fixture.detectChanges();
      fixture.componentInstance.draft.set(' OTHER-9 ');

      // WHEN Enter sends it
      submit();

      // THEN
      expect(host().querySelector('generic-input')).not.toBeNull();
      expect(selected).toEqual(['OTHER-9']);
    });

    it('switchMode_anyWay_clearsTheErrorAndCanGoBackToTheList', () => {
      // GIVEN the typed field sent empty, which shows its message
      fixture.componentInstance.switchMode();
      fixture.componentInstance.draft.set('');
      submit();
      expect(fixture.componentInstance.error()).toBe(COURSE_REQUIRED_MESSAGE);

      // WHEN the user goes back to the list
      fixture.componentInstance.switchMode();
      fixture.detectChanges();

      // THEN the message is gone and the way back to the typed field is offered again
      expect(fixture.componentInstance.error()).toBe('');
      expect(fixture.componentInstance.mode()).toBe('list');
      expect(host().querySelector('.mode-switch')?.textContent).toContain(
        'Escribir el identificador',
      );
    });

    it('switchButton_isNotASubmit_soItNeverEmits', () => {
      // GIVEN the button that moves between the list and the typed field
      const button = host().querySelector<HTMLButtonElement>('.mode-switch button');

      // WHEN it is clicked
      button?.click();

      // THEN it only switches the way to give the course
      expect(button?.getAttribute('type')).toBe('button');
      expect(selected).toEqual([]);
    });
  });

  // --- What the user sees in the real typed field (no courses given, so there is no list), which
  // the specs above read from the signals ---

  it('form_rendered_namesTheFieldAndSaysHowThePanelOpens', () => {
    // GIVEN the form as it is first rendered
    // WHEN the user reads it
    // THEN the field and its hint are there, and there is no button to confirm
    expect(host().querySelector('generic-input label')?.textContent?.trim()).toBe('Curso');
    expect(field().placeholder).toBe('Identificador del curso');
    expect(host().querySelector('generic-input .tpi-hint')?.textContent?.trim()).toBe(
      COURSE_TYPED_HINT,
    );
    expect(host().querySelector('button[type="submit"]')).toBeNull();
    expect(host().textContent).not.toContain('Ver panel');
    expect(host().textContent).not.toContain(COURSE_REQUIRED_MESSAGE);
  });

  it('form_typedField_isTheOnlyTextField_soEnterSubmitsTheFormByItself', () => {
    // GIVEN the typed field, with no button to confirm
    // WHEN the browser decides what Enter does: a form with a single text field submits itself
    // THEN a second text field would take that away without any other test failing
    expect(host().querySelectorAll('form input').length).toBe(1);
  });

  it('form_blankFieldEnter_showsTheMessageAndEmitsNothing', () => {
    // GIVEN a field with only spaces
    type('   ');

    // WHEN Enter sends the form
    host()
      .querySelector('form')
      ?.dispatchEvent(new Event('submit', { cancelable: true }));
    fixture.detectChanges();

    // THEN
    expect(selected).toEqual([]);
    expect(host().textContent).toContain(COURSE_REQUIRED_MESSAGE);
  });

  it('typing_afterTheMessage_clearsItAtOnce', () => {
    // GIVEN the message of an empty field that was sent
    host()
      .querySelector('form')
      ?.dispatchEvent(new Event('submit', { cancelable: true }));
    fixture.detectChanges();
    expect(host().textContent).toContain(COURSE_REQUIRED_MESSAGE);

    // WHEN the user starts typing
    type('C');

    // THEN the message is gone, and the hint is back
    expect(host().textContent).not.toContain(COURSE_REQUIRED_MESSAGE);
    expect(host().querySelector('generic-input .tpi-hint')?.textContent?.trim()).toBe(
      COURSE_TYPED_HINT,
    );
  });

  it('courseId_inputChangesAfterTyping_replacesWhatWasTyped', () => {
    // GIVEN the user typed a course and did not send it
    fixture.componentRef.setInput('courseId', 'CURS-7');
    fixture.detectChanges();
    type('CURS-DRAFT');

    // WHEN the route moves to another course
    fixture.componentRef.setInput('courseId', 'CURS-8');
    fixture.detectChanges();

    // THEN the field follows the course on screen
    expect(field().value).toBe('CURS-8');
  });

  it('submit_sameCourseTwice_emitsEachTime', () => {
    // GIVEN a course typed in the field
    type('CURS-1');

    // WHEN Enter sends it twice
    host()
      .querySelector('form')
      ?.dispatchEvent(new Event('submit', { cancelable: true }));
    host()
      .querySelector('form')
      ?.dispatchEvent(new Event('submit', { cancelable: true }));

    // THEN the form keeps no memory of what it already sent
    expect(selected).toEqual(['CURS-1', 'CURS-1']);
  });
});
