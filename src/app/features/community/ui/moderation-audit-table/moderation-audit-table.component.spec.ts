import { type Provider } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { NEVER, Observable, of } from 'rxjs';

import { beforeEach, describe, expect, it } from 'vitest';

import {
  provideEnglishI18n,
  provideFakeI18n,
  provideSpanishI18n,
} from '../../../../core/i18n/i18n-testing';
import { MiniProfile } from '../../../../core/models/mini-profile.model';
import { MiniProfileService } from '../../../../core/services/mini-profile.service';
import { snakeToCamel, transformKeys } from '../../../../core/utils/case-converter.util';
import {
  MODERATION_AUDIT_ACTIONS,
  type ModerationAuditItem,
} from '../../data-access/community.models';
import { toModerationAuditPage } from '../../data-access/moderation-audit';
import { MODERATION_AUDIT_BACKEND_PAGE } from '../../data-access/moderation-audit.fixtures';
import { ModerationAuditTableComponent } from './moderation-audit-table.component';

function item(overrides: Partial<ModerationAuditItem> = {}): ModerationAuditItem {
  return {
    id: 'audit-1',
    cohortId: 'cohort-1',
    createdAt: '2026-10-25T14:30:00Z',
    moderatorUserId: 'user-mod-1',
    moderatorDisplayName: 'Prof. Garcia',
    moderatorRole: 'PROFESSOR',
    isDelegated: false,
    action: 'HIDE_CONTENT',
    targetType: 'POST',
    targetId: 'post-100',
    targetPostId: 'post-100',
    targetExcerpt: 'Pregunta fuera de lugar',
    reason: 'Incumple normas',
    ...overrides,
  };
}

describe('ModerationAuditTableComponent', () => {
  let fixture: ComponentFixture<ModerationAuditTableComponent>;
  let component: ModerationAuditTableComponent;
  let host: HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ModerationAuditTableComponent],
      providers: [
        provideFakeI18n(),
        provideRouter([]),
        {
          provide: MiniProfileService,
          useValue: {
            get: (id: string): Observable<MiniProfile> =>
              id === 'user-mod-1'
                ? of({
                    id,
                    firstNames: 'Carlos',
                    lastNames: 'Docente',
                    currentRole: 'PROFESSOR',
                    username: 'cdocente',
                    status: 'ACTIVE',
                    avatarUrl: null,
                  })
                : NEVER,
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ModerationAuditTableComponent);
    component = fixture.componentInstance;
    host = fixture.nativeElement as HTMLElement;
  });

  it('renders an empty state when there are no items and no active filters', () => {
    fixture.componentRef.setInput('items', []);
    fixture.componentRef.setInput('actionFilter', null);
    fixture.componentRef.setInput('moderatorFilter', null);
    fixture.detectChanges();

    const empty = host.querySelector('generic-empty-state');
    expect(empty).not.toBeNull();
    expect(host.querySelector('generic-table')).toBeNull();
  });

  it('renders a filtered empty state with reset button when filters yield no items', () => {
    let resetEmitted = false;
    component.resetFilters.subscribe(() => {
      resetEmitted = true;
    });

    fixture.componentRef.setInput('items', []);
    fixture.componentRef.setInput('actionFilter', 'HIDE_CONTENT');
    fixture.detectChanges();

    const empty = host.querySelector('generic-empty-state');
    expect(empty).not.toBeNull();

    const resetBtn = host.querySelector<HTMLButtonElement>('button[genericButton]');
    expect(resetBtn).not.toBeNull();
    resetBtn?.click();
    expect(resetEmitted).toBe(true);
  });

  it('renders skeleton lines while loading the first page', () => {
    fixture.componentRef.setInput('items', []);
    fixture.componentRef.setInput('loading', true);
    fixture.detectChanges();

    expect(host.querySelector('generic-skeleton')).not.toBeNull();
  });

  it('renders the audit table when items are present', () => {
    const row = item();
    fixture.componentRef.setInput('items', [row]);
    fixture.componentRef.setInput('total', 1);
    fixture.componentRef.setInput('cohortId', 'cohort-1');
    fixture.detectChanges();

    expect(host.querySelector('generic-table')).not.toBeNull();
  });

  it('emits actionFilterChange when action select changes', () => {
    let selected: string | null = 'unset';
    component.actionFilterChange.subscribe(val => {
      selected = val;
    });

    component.onActionChange('HIDE_CONTENT');
    expect(selected).toBe('HIDE_CONTENT');

    component.onActionChange('');
    expect(selected).toBeNull();
  });

  it('emits moderatorFilterChange when moderator select changes', () => {
    let selected: string | null = 'unset';
    component.moderatorFilterChange.subscribe(val => {
      selected = val;
    });

    component.onModeratorChange('mod-99');
    expect(selected).toBe('mod-99');

    component.onModeratorChange('');
    expect(selected).toBeNull();
  });

  it('renders pagination when total exceeds pageSize', () => {
    fixture.componentRef.setInput('items', [item()]);
    fixture.componentRef.setInput('total', 25);
    fixture.componentRef.setInput('pageSize', 10);
    fixture.detectChanges();

    expect(host.querySelector('generic-pagination')).not.toBeNull();
  });

  it('computes correct target link for posts', () => {
    fixture.componentRef.setInput('cohortId', 'c-1');
    const link = component.targetLink(
      item({ targetType: 'POST', targetId: 'p-1', targetPostId: null }),
    );
    expect(link).toEqual(['/courses', 'c-1', 'community', 'posts', 'p-1']);
  });
});

describe('ModerationAuditTableComponent with a real backend page', () => {
  const render = async (i18n: Provider): Promise<HTMLElement> => {
    await TestBed.configureTestingModule({
      imports: [ModerationAuditTableComponent],
      providers: [
        i18n,
        provideRouter([]),
        { provide: MiniProfileService, useValue: { get: (): Observable<MiniProfile> => NEVER } },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(ModerationAuditTableComponent);
    const page = toModerationAuditPage(transformKeys(MODERATION_AUDIT_BACKEND_PAGE, snakeToCamel));
    fixture.componentRef.setInput('items', page.items);
    fixture.componentRef.setInput('total', page.total);
    fixture.componentRef.setInput('pageSize', 20);
    fixture.componentRef.setInput('cohortId', 'cohort-1');
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  it('shows translated actions and roles, never raw keys, in Spanish', async () => {
    const host = await render(provideSpanishI18n());
    const text = host.querySelector('generic-table')?.textContent ?? '';

    expect(text).not.toContain('community.moderation');
    expect(text).not.toContain('undefined');
    expect(text).toContain('Cerrar publicación');
    expect(text).toContain('Editar etiquetas');
    expect(text).toContain('Docente (solo lectura)');
  });

  it('shows translated actions and roles, never raw keys, in English', async () => {
    const host = await render(provideEnglishI18n());
    const text = host.querySelector('generic-table')?.textContent ?? '';

    expect(text).not.toContain('community.moderation');
    expect(text).not.toContain('undefined');
    expect(text).toContain('Unlock post');
    expect(text).toContain('Administrator');
  });

  it('offers one action filter option per action code the backend records', async () => {
    const host = await render(provideSpanishI18n());
    const options = Array.from(host.querySelectorAll('generic-select option')).map(
      option => (option as HTMLOptionElement).value,
    );

    expect(options.filter(value => value !== '')).toEqual(
      expect.arrayContaining([...MODERATION_AUDIT_ACTIONS]),
    );
    expect(options).not.toContain('CLOSE_QUESTION');
  });
});
