import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { AttendanceStatus } from '../../../data-access/attendance/attendance.models';
import {
  AttendanceStatusEdit,
  AttendanceStatusesEditorComponent,
} from './attendance-statuses-editor.component';

describe('AttendanceStatusesEditorComponent', () => {
  let fixture: ComponentFixture<AttendanceStatusesEditorComponent>;
  let component: AttendanceStatusesEditorComponent;

  const mockStatuses: AttendanceStatus[] = [
    {
      id: 'stat-present',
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
      id: 'stat-absent',
      code: 'ABSENT',
      name: 'Ausente',
      letter: 'A',
      color: 'RED',
      value: 0,
      systemDefined: true,
      active: true,
      sortOrder: 1,
    },
    {
      id: 'stat-custom',
      code: 'REMOTE',
      name: 'Remoto',
      letter: 'R',
      color: 'BLUE',
      value: 1,
      systemDefined: false,
      active: true,
      sortOrder: 2,
    },
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AttendanceStatusesEditorComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();

    fixture = TestBed.createComponent(AttendanceStatusesEditorComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('statuses', mockStatuses);
    fixture.detectChanges();
  });

  it('renders generic-table with rows populated from statuses', () => {
    expect(asProtected(component).rows().length).toBe(3);
    expect(asProtected(component).columns().length).toBe(5);
  });

  interface ProtectedStatusesEditor {
    rows(): readonly unknown[];
    columns(): readonly unknown[];
    isSystem(id: string): boolean;
    fieldValue(id: string, field: string): string;
    colorOf(id: string): string;
    onActive(id: string, active: boolean): void;
    onRemove(id: string): void;
  }

  function asProtected(target: AttendanceStatusesEditorComponent): ProtectedStatusesEditor {
    return target as unknown as ProtectedStatusesEditor;
  }

  it('identifies system statuses accurately', () => {
    expect(asProtected(component).isSystem('stat-present')).toBe(true);
    expect(asProtected(component).isSystem('stat-custom')).toBe(false);
  });

  it('retrieves default field values and colors for each status row', () => {
    expect(asProtected(component).fieldValue('stat-present', 'name')).toBe('Presente');
    expect(asProtected(component).fieldValue('stat-present', 'letter')).toBe('P');
    expect(asProtected(component).colorOf('stat-present')).toBe('GREEN');
    expect(asProtected(component).colorOf('stat-custom')).toBe('BLUE');
  });

  it('emits edit event when active is toggled', () => {
    let emittedEdit: AttendanceStatusEdit | undefined;
    component.edit.subscribe(e => (emittedEdit = e));

    asProtected(component).onActive('stat-custom', false);
    expect(emittedEdit).toEqual({
      statusId: 'stat-custom',
      changes: { active: false },
    });
  });

  it('emits remove event when remove button is clicked', () => {
    let removedId = '';
    component.remove.subscribe(id => (removedId = id));

    asProtected(component).onRemove('stat-custom');
    expect(removedId).toBe('stat-custom');
  });
});
