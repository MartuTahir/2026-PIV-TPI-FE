import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, of } from 'rxjs';
import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { AttendanceSettingsStore } from '../../../data-access/attendance/attendance-settings.store';
import {
  AttendanceSettings,
  AttendanceAlertRule,
  AttendanceStatus,
  DEFAULT_ALERT_RULES,
  UpdateAttendanceSettingsRequest,
} from '../../../data-access/attendance/attendance.models';
import { CohortContextFacade } from '../../../data-access/cohort-context.facade';
import { AttendanceSettingsPageComponent } from './attendance-settings-page.component';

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
  {
    id: 'absent',
    code: 'ABSENT',
    name: 'Ausente',
    letter: 'A',
    color: 'RED',
    value: 0,
    systemDefined: true,
    active: true,
    sortOrder: 1,
  },
];

function settings(overrides: Partial<AttendanceSettings> = {}): AttendanceSettings {
  return {
    entryMode: 'KEYS',
    nextStudentKey: 'ArrowDown',
    alertHighVisible: true,
    alertMediumVisible: true,
    alertLowVisible: true,
    absenceThresholdType: 'COUNT',
    absenceThresholdCount: 3,
    absenceThresholdPercent: 25,
    qrStepSeconds: 4,
    alertRules: [...DEFAULT_ALERT_RULES],
    statuses,
    ...overrides,
  };
}

class StoreStub {
  readonly settings = signal<AttendanceSettings | undefined>(settings());
  readonly statuses = signal(statuses);
  readonly activeStatuses = signal(statuses);
  saveSettings = vi.fn<
    (request: UpdateAttendanceSettingsRequest) => Observable<AttendanceSettings>
  >(request => of({ ...request, statuses }));
  reload = vi.fn();
  createStatus = vi.fn();
  updateStatus = vi.fn();
  deleteStatus = vi.fn();
}

describe('AttendanceSettingsPageComponent', () => {
  let fixture: ComponentFixture<AttendanceSettingsPageComponent>;
  let store: StoreStub;

  function dom(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function bodyText(): string {
    return document.body.textContent ?? '';
  }

  /** Row of an alert type, found by the name it shows. */
  function ruleRow(name: string): HTMLElement {
    return Array.from(dom().querySelectorAll<HTMLElement>('li.rule')).find(row =>
      row.querySelector('.rule-name')?.textContent?.includes(name),
    )!;
  }

  function switchFor(name: string): HTMLInputElement {
    return ruleRow(name).querySelector<HTMLInputElement>('generic-switch input')!;
  }

  function rulesWith(changes: Record<string, Partial<AttendanceAlertRule>>): AttendanceAlertRule[] {
    return DEFAULT_ALERT_RULES.map(rule => ({ ...rule, ...changes[rule.type] }));
  }

  function buttonWithText(text: string): HTMLElement {
    return Array.from(document.querySelectorAll<HTMLElement>('generic-button button')).find(
      button => button.textContent?.includes(text),
    )!;
  }

  async function create(initial: AttendanceSettings = settings()): Promise<void> {
    store = new StoreStub();
    store.settings.set(initial);
    await TestBed.configureTestingModule({
      imports: [AttendanceSettingsPageComponent],
      providers: [provideSpanishI18n(), { provide: AttendanceSettingsStore, useValue: store }],
    }).compileComponents();
    TestBed.inject(CohortContextFacade).setMembership({
      courseCohortId: 'cohort-1',
      role: 'PROFESSOR',
      canRead: true,
      canWrite: true,
    });
    fixture = TestBed.createComponent(AttendanceSettingsPageComponent);
    fixture.detectChanges();
  }

  it('lists every alert type with its level and a switch', async () => {
    await create();

    expect(dom().querySelectorAll('li.rule').length).toBe(6);
    expect(ruleRow('Red externa')).toBeDefined();
    expect(switchFor('Red externa').checked).toBe(true);
  });

  it('asks before hiding an alert of the high level and saves only after confirming', async () => {
    await create();

    switchFor('Dispositivo compartido').click();
    fixture.detectChanges();

    expect(bodyText()).toContain('Se recomienda no desactivar las alertas altas');
    expect(store.saveSettings).not.toHaveBeenCalled();

    buttonWithText('Desactivar igual').click();
    fixture.detectChanges();

    expect(store.saveSettings).toHaveBeenCalledTimes(1);
    const saved = store.saveSettings.mock.calls[0][0].alertRules;
    expect(saved.find(rule => rule.type === 'SHARED_DEVICE')?.visible).toBe(false);
    expect(saved.find(rule => rule.type === 'EXTERNAL_NETWORK')?.visible).toBe(true);
    expect(bodyText()).toContain('Cambios guardados. Se aplican a todo el curso.');
  });

  it('keeps the alert visible when the dialog is cancelled', async () => {
    await create();

    switchFor('Dispositivo compartido').click();
    fixture.detectChanges();
    buttonWithText('Cancelar').click();
    fixture.detectChanges();

    expect(store.saveSettings).not.toHaveBeenCalled();
    expect(switchFor('Dispositivo compartido').checked).toBe(true);
  });

  it('hides a lower level alert without asking while another one stays visible', async () => {
    await create();

    switchFor('Red externa').click();
    fixture.detectChanges();

    expect(store.saveSettings).toHaveBeenCalledTimes(1);
    const saved = store.saveSettings.mock.calls[0][0].alertRules;
    expect(saved.find(rule => rule.type === 'EXTERNAL_NETWORK')?.visible).toBe(false);
  });

  it('warns that no alerts will be received when the last visible one is hidden', async () => {
    const hidden = rulesWith(
      Object.fromEntries(
        DEFAULT_ALERT_RULES.filter(rule => rule.type !== 'EXTERNAL_NETWORK').map(rule => [
          rule.type,
          { visible: false },
        ]),
      ),
    );
    await create(settings({ alertRules: hidden }));

    switchFor('Red externa').click();
    fixture.detectChanges();

    expect(bodyText()).toContain('No vas a recibir alertas');
    expect(store.saveSettings).not.toHaveBeenCalled();

    buttonWithText('Desactivar todas').click();
    fixture.detectChanges();

    const saved = store.saveSettings.mock.calls[0][0].alertRules;
    expect(saved.every(rule => !rule.visible)).toBe(true);
  });

  it('turns an alert back on without asking', async () => {
    await create(settings({ alertRules: rulesWith({ EXTERNAL_NETWORK: { visible: false } }) }));

    switchFor('Red externa').click();
    fixture.detectChanges();

    const saved = store.saveSettings.mock.calls[0][0].alertRules;
    expect(saved.find(rule => rule.type === 'EXTERNAL_NETWORK')?.visible).toBe(true);
  });

  it('changes the level of one alert type', async () => {
    await create();
    const select = ruleRow('Red externa').querySelector<HTMLSelectElement>('select')!;

    select.value = 'HIGH';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    fixture.detectChanges();

    const saved = store.saveSettings.mock.calls[0][0].alertRules;
    expect(saved.find(rule => rule.type === 'EXTERNAL_NETWORK')?.level).toBe('HIGH');
    expect(saved.find(rule => rule.type === 'SHARED_DEVICE')?.level).toBe('HIGH');
  });

  describe('QR time', () => {
    function secondsInput(): HTMLInputElement {
      return Array.from(dom().querySelectorAll('generic-input'))
        .find(host => host.textContent?.includes('Segundos hasta que cambie'))!
        .querySelector<HTMLInputElement>('input')!;
    }

    function type(value: string): void {
      const input = secondsInput();
      input.value = value;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      fixture.detectChanges();
    }

    it('saves the seconds after the professor stops typing', async () => {
      vi.useFakeTimers();
      try {
        await create();

        type('8');
        expect(store.saveSettings).not.toHaveBeenCalled();
        vi.advanceTimersByTime(700);

        expect(store.saveSettings.mock.calls[0][0].qrStepSeconds).toBe(8);
      } finally {
        vi.useRealTimers();
      }
    });

    it('rejects a time out of range', async () => {
      vi.useFakeTimers();
      try {
        await create();

        type('2');
        vi.advanceTimersByTime(700);
        fixture.detectChanges();

        expect(store.saveSettings).not.toHaveBeenCalled();
        expect(dom().textContent).toContain('Ingresá un número entero entre 3 y 30.');
      } finally {
        vi.useRealTimers();
      }
    });

    it('warns that a long time makes the code easy to share', async () => {
      await create();
      expect(dom().textContent).not.toContain('es fácil de compartir');

      type('15');

      expect(dom().textContent).toContain('Un código que dura tanto es fácil de compartir');
    });
  });

  it('restores the default values and keeps how the list is marked', async () => {
    await create(
      settings({
        entryMode: 'CHECKS',
        nextStudentKey: 'Enter',
        absenceThresholdCount: 9,
        qrStepSeconds: 12,
        alertRules: rulesWith({ SHARED_DEVICE: { visible: false } }),
      }),
    );
    const reset = Array.from(dom().querySelectorAll<HTMLElement>('generic-button button')).find(
      button => button.textContent?.includes('Restablecer valores'),
    )!;

    reset.click();
    fixture.detectChanges();

    expect(store.saveSettings.mock.calls[0][0]).toEqual({
      entryMode: 'CHECKS',
      nextStudentKey: 'Enter',
      alertHighVisible: true,
      alertMediumVisible: true,
      alertLowVisible: true,
      absenceThresholdType: 'COUNT',
      absenceThresholdCount: 3,
      absenceThresholdPercent: 25,
      qrStepSeconds: 4,
      alertRules: [...DEFAULT_ALERT_RULES],
    });
  });

  it('no longer configures how the list is marked', async () => {
    await create();

    expect(dom().textContent).not.toContain('Forma de marcar');
    expect(dom().textContent).not.toContain('Tecla para pasar al siguiente alumno');
  });
});
