import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import {
  AttendanceRosterStudent,
  AttendanceStatus,
} from '../../../data-access/attendance/attendance.models';
import {
  AttendanceManualTableComponent,
  AttendanceMarkChange,
} from './attendance-manual-table.component';

function status(id: string, letter: string, name: string): AttendanceStatus {
  return {
    id,
    code: name.toUpperCase(),
    name,
    letter,
    color: 'GREEN',
    value: 1,
    systemDefined: false,
    active: true,
    sortOrder: 0,
  };
}

describe('AttendanceManualTableComponent', () => {
  let fixture: ComponentFixture<AttendanceManualTableComponent>;
  let changes: AttendanceMarkChange[];

  const students: AttendanceRosterStudent[] = [
    { studentId: 's1', fullName: 'Ana Lopez' },
    { studentId: 's2', fullName: 'Bruno Diaz' },
    { studentId: 's3', fullName: 'Carla Perez' },
  ];
  const statuses = [
    status('present', 'P', 'Presente'),
    status('absent', 'A', 'Ausente'),
    status('late', 'T', 'Llegó tarde'),
  ];

  function render(inputs: Record<string, unknown> = {}): void {
    fixture.componentRef.setInput('students', students);
    fixture.componentRef.setInput('statuses', statuses);
    for (const [name, value] of Object.entries(inputs)) {
      if (name !== 'unarmed') fixture.componentRef.setInput(name, value);
    }
    fixture.detectChanges();
    // The keyboard belongs to the list once the professor has focused or clicked inside it.
    if (!inputs['entryMode'] && !inputs['unarmed']) {
      zone().dispatchEvent(new Event('focusin', { bubbles: true }));
      fixture.detectChanges();
    }
  }

  function zone(): HTMLElement {
    return (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('.focus-zone')!;
  }

  function press(key: string, modifiers: KeyboardEventInit = {}): KeyboardEvent {
    const event = new KeyboardEvent('keydown', {
      key,
      bubbles: true,
      cancelable: true,
      ...modifiers,
    });
    zone().dispatchEvent(event);
    fixture.detectChanges();
    return event;
  }

  function selectedName(): string {
    return (
      (fixture.nativeElement as HTMLElement)
        .querySelector('.cell.name.selected')
        ?.textContent?.trim() ?? ''
    );
  }

  function announcement(): string {
    return (
      (fixture.nativeElement as HTMLElement).querySelector('[aria-live="polite"]')?.textContent ??
      ''
    );
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AttendanceManualTableComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();
    fixture = TestBed.createComponent(AttendanceManualTableComponent);
    changes = [];
    fixture.componentInstance.markChange.subscribe(change => changes.push(change));
  });

  describe('keyboard mode', () => {
    it('makes the table container focusable and starts on the first student', () => {
      render();

      expect(zone().getAttribute('tabindex')).toBe('0');
      expect(selectedName()).toBe('Ana Lopez');
    });

    it('marks the selected student with the status letter and moves to the next one', () => {
      render();

      const event = press('p');

      expect(event.defaultPrevented).toBe(true);
      expect(changes).toEqual([{ studentId: 's1', statusId: 'present' }]);
      expect(selectedName()).toBe('Bruno Diaz');
      expect(announcement()).toContain('Ana Lopez: Presente');
    });

    it('accepts the letter in upper case too', () => {
      render();

      press('A');

      expect(changes).toEqual([{ studentId: 's1', statusId: 'absent' }]);
    });

    it('ignores letters that belong to no active status', () => {
      render();

      const event = press('x');

      expect(changes).toEqual([]);
      expect(event.defaultPrevented).toBe(false);
      expect(selectedName()).toBe('Ana Lopez');
    });

    it('moves to the next student with ArrowDown without marking', () => {
      render();

      press('ArrowDown');

      expect(changes).toEqual([]);
      expect(selectedName()).toBe('Bruno Diaz');
    });

    it('moves to the next student with the configured key', () => {
      render({ nextStudentKey: 'Enter' });

      press('Enter');

      expect(changes).toEqual([]);
      expect(selectedName()).toBe('Bruno Diaz');
    });

    it('moves back with ArrowUp and with Backspace, and Backspace never clears a mark', () => {
      render({ marks: { s1: 'present', s2: 'absent' } });
      press('ArrowDown');
      press('ArrowDown');
      expect(selectedName()).toBe('Carla Perez');

      press('Backspace');
      expect(selectedName()).toBe('Bruno Diaz');
      press('ArrowUp');
      expect(selectedName()).toBe('Ana Lopez');

      expect(changes).toEqual([]);
    });

    it('stays on the first student when moving back from the top', () => {
      render();

      press('ArrowUp');

      expect(selectedName()).toBe('Ana Lopez');
    });

    it('clears the mark of the selected student with Delete and stays on that student', () => {
      render({ marks: { s1: 'present' } });

      press('Delete');

      expect(changes).toEqual([{ studentId: 's1', statusId: null }]);
      expect(selectedName()).toBe('Ana Lopez');
    });

    it('stays on the last student and announces the end of the list', () => {
      render();
      press('ArrowDown');
      press('ArrowDown');
      expect(selectedName()).toBe('Carla Perez');

      press('p');

      expect(changes).toEqual([{ studentId: 's3', statusId: 'present' }]);
      expect(selectedName()).toBe('Carla Perez');
      expect(announcement()).toContain('Llegaste al final de la lista.');
    });

    it('announces the end of the list when trying to move past the last student', () => {
      render();
      press('ArrowDown');
      press('ArrowDown');

      press('ArrowDown');

      expect(selectedName()).toBe('Carla Perez');
      expect(announcement()).toBe('Llegaste al final de la lista.');
    });

    it('leaves keys with Ctrl, Meta or Alt to the browser', () => {
      render();

      const event = press('p', { ctrlKey: true });
      press('a', { metaKey: true });
      press('t', { altKey: true });

      expect(event.defaultPrevented).toBe(false);
      expect(changes).toEqual([]);
      expect(selectedName()).toBe('Ana Lopez');
    });

    it('selects the clicked row and continues marking from there', () => {
      render();
      const rows = (fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr');

      (rows[2] as HTMLElement).click();
      fixture.detectChanges();
      press('a');

      expect(changes).toEqual([{ studentId: 's3', statusId: 'absent' }]);
    });

    function statusButtons(): HTMLButtonElement[] {
      return Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('.status-btn'),
      );
    }

    function pressOn(target: HTMLElement, key: string): KeyboardEvent {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      target.dispatchEvent(event);
      fixture.detectChanges();
      return event;
    }

    it('ignores the letters until the professor clicks inside the list', () => {
      render({ unarmed: true });

      press('p');

      expect(changes).toEqual([]);
      expect(selectedName()).toBe('');
    });

    it('releases the keyboard with a click outside the list or with Escape', () => {
      render();
      document.body.click();
      fixture.detectChanges();
      press('p');
      expect(changes).toEqual([]);

      statusButtons()[0].click();
      fixture.detectChanges();
      press('Escape');
      press('p');
      expect(changes).toEqual([]);
    });

    it('leaves the letters typed in a field of the page alone', () => {
      render();
      const field = document.createElement('input');
      document.body.appendChild(field);

      const event = new KeyboardEvent('keydown', { key: 'p', bubbles: true, cancelable: true });
      field.dispatchEvent(event);
      field.remove();

      expect(changes).toEqual([]);
      expect(event.defaultPrevented).toBe(false);
    });

    it('frames the status that was clicked, so the professor sees what the keys will change', () => {
      render({ unarmed: true });

      expect(statusButtons()[0].classList.contains('selected')).toBe(false);
      statusButtons()[2].click();
      fixture.detectChanges();

      expect(statusButtons()[2].classList.contains('selected')).toBe(true);
      expect(statusButtons()[2].getAttribute('aria-pressed')).toBe('true');
      expect(statusButtons()[0].classList.contains('selected')).toBe(false);
    });

    it('changes the clicked status with the letter and moves to the next one', () => {
      render();
      statusButtons()[1].click();
      fixture.detectChanges();

      const event = pressOn(statusButtons()[1], 't');

      expect(event.defaultPrevented).toBe(true);
      expect(changes).toEqual([{ studentId: 's2', statusId: 'late' }]);
      expect(selectedName()).toBe('Carla Perez');
    });

    it('keeps the keys working from the status button after it moves down the list', () => {
      render();
      statusButtons()[0].click();
      fixture.detectChanges();

      pressOn(statusButtons()[0], 'p');
      pressOn(statusButtons()[0], 'a');

      expect(changes).toEqual([
        { studentId: 's1', statusId: 'present' },
        { studentId: 's2', statusId: 'absent' },
      ]);
    });

    it('does not let the buttons of a read only list be selected', () => {
      render({ readOnly: true });

      expect(statusButtons().every(button => button.disabled)).toBe(true);
    });

    it('does not show the name of the status when it is told not to', () => {
      render({ marks: { s1: 'present' }, showStatusName: false });
      const text = (fixture.nativeElement as HTMLElement).textContent ?? '';

      expect(text).not.toContain('Presente');
    });

    it('adds an alerts column with the alerts of each student', () => {
      render({
        alertsByStudent: {
          s2: [
            {
              id: 'a1',
              type: 'EXTERNAL_NETWORK',
              level: 'LOW',
              networkZone: 'EXTERNAL',
              studentId: 's2',
              createdDatetime: '2026-10-15T10:00:00Z',
            },
          ],
        },
      });
      const text = (fixture.nativeElement as HTMLElement).textContent ?? '';

      expect(text).toContain('Alertas');
      expect(text).toContain('Red externa');
    });

    it('does nothing when it is read only', () => {
      render({ readOnly: true });

      press('p');

      expect(zone().getAttribute('tabindex')).toBeNull();
      expect(changes).toEqual([]);
    });

    it('announces the status of a student when the selection moves onto it', () => {
      render({ marks: { s2: 'late' } });

      press('ArrowDown');

      expect(announcement()).toBe('Bruno Diaz: Llegó tarde');
    });

    it('shows the status letter next to its name and "Sin marcar" for the others', () => {
      render({ marks: { s1: 'present' } });
      const text = (fixture.nativeElement as HTMLElement).textContent ?? '';

      expect(text).toContain('Presente');
      expect(text).toContain('Sin marcar');
    });
  });

  describe('checkbox mode', () => {
    function checkboxes(): HTMLInputElement[] {
      return Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLInputElement>(
          'generic-checkbox input[type="checkbox"]',
        ),
      );
    }

    it('renders one checkbox per status and student and is not a keyboard zone', () => {
      render({ entryMode: 'CHECKS' });

      expect(checkboxes().length).toBe(students.length * statuses.length);
      expect(zone().getAttribute('tabindex')).toBeNull();
    });

    it('does not react to letters', () => {
      render({ entryMode: 'CHECKS' });

      press('p');

      expect(changes).toEqual([]);
    });

    it('reports the ticked status of a student without moving anywhere', () => {
      render({ entryMode: 'CHECKS' });

      checkboxes()[1].click();

      expect(changes).toEqual([{ studentId: 's1', statusId: 'absent' }]);
    });

    it('replaces the previous status when another one is ticked', () => {
      render({ entryMode: 'CHECKS', marks: { s1: 'present' } });
      const first = checkboxes();
      expect(first[0].checked).toBe(true);

      first[1].click();
      fixture.componentRef.setInput('marks', { s1: 'absent' });
      fixture.detectChanges();

      expect(changes).toEqual([{ studentId: 's1', statusId: 'absent' }]);
      expect(checkboxes()[0].checked).toBe(false);
      expect(checkboxes()[1].checked).toBe(true);
    });

    it('leaves the student unmarked when the ticked status is unticked', () => {
      render({ entryMode: 'CHECKS', marks: { s1: 'present' } });

      checkboxes()[0].click();

      expect(changes).toEqual([{ studentId: 's1', statusId: null }]);
    });

    it('ignores changes when it is read only', () => {
      render({ entryMode: 'CHECKS', readOnly: true });

      checkboxes()[0].click();

      expect(changes).toEqual([]);
    });
  });
});
