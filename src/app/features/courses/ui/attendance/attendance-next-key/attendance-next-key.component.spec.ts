import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { AttendanceStatus } from '../../../data-access/attendance/attendance.models';
import { AttendanceNextKeyComponent } from './attendance-next-key.component';

const statuses: AttendanceStatus[] = [
  {
    id: 'present',
    code: 'PRESENT',
    name: 'Presente',
    letter: 'P',
    color: 'GREEN',
    value: 1,
    systemDefined: true,
    active: true,
    sortOrder: 0,
  },
];

describe('AttendanceNextKeyComponent', () => {
  let fixture: ComponentFixture<AttendanceNextKeyComponent>;
  let picked: string[];

  function button(): HTMLElement {
    return (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('button')!;
  }

  function pressKey(key: string): void {
    button().dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AttendanceNextKeyComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();
    fixture = TestBed.createComponent(AttendanceNextKeyComponent);
    picked = [];
    fixture.componentInstance.keyChange.subscribe(key => picked.push(key));
    fixture.componentRef.setInput('key', 'ArrowDown');
    fixture.componentRef.setInput('statuses', statuses);
    fixture.detectChanges();
  });

  it('shows the current key by its readable name', () => {
    expect(button().textContent).toContain('Siguiente alumno: Flecha abajo');
  });

  it('emits the key pressed after arming the button', () => {
    button().click();
    fixture.detectChanges();
    expect(button().textContent).toContain('Apretá la tecla que quieras usar');

    pressKey('Enter');

    expect(picked).toEqual(['Enter']);
  });

  it('rejects reserved keys and keeps waiting', () => {
    button().click();
    fixture.detectChanges();

    pressKey('Backspace');

    expect(picked).toEqual([]);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Esa tecla está reservada. Elegí otra.',
    );
  });

  it('rejects the letter of an active status', () => {
    button().click();
    fixture.detectChanges();

    pressKey('p');

    expect(picked).toEqual([]);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Esa tecla ya la usa un estado. Elegí otra.',
    );
  });

  it('cancels with Escape', () => {
    button().click();
    fixture.detectChanges();

    pressKey('Escape');

    expect(picked).toEqual([]);
    expect(button().textContent).toContain('Siguiente alumno');
  });

  it('ignores keys while it is not waiting for one', () => {
    pressKey('Enter');

    expect(picked).toEqual([]);
  });

  it('does not react when it is disabled', () => {
    fixture.componentRef.setInput('disabled', true);
    fixture.detectChanges();

    expect((button() as HTMLButtonElement).disabled).toBe(true);
  });
});
