import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NEVER, Observable, of } from 'rxjs';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { RegionalFormatService } from '../../../../core/format';
import { MiniProfileService } from '../../../../core/services/mini-profile.service';
import type { ModeratorRow } from '../../data-access/cohort-moderators.store';
import { ModeratorsHistoryTableComponent } from './moderators-history-table.component';

const UUID = '0b6f5c2e-7d1a-4c3b-9e8f-1a2b3c4d5e6f';

function row(overrides: Partial<ModeratorRow> = {}): ModeratorRow {
  return {
    id: 'm-1',
    studentUserId: 's-1',
    assignedByUserId: 't-1',
    assignedAt: '2026-10-01T10:00:00Z',
    expiresAt: null,
    revokedAt: null,
    revokedByUserId: null,
    reason: 'Helpful',
    revocationReason: null,
    active: true,
    studentName: 'Ana Perez',
    status: 'active',
    ...overrides,
  };
}

describe('ModeratorsHistoryTableComponent', () => {
  let fixture: ComponentFixture<ModeratorsHistoryTableComponent>;
  let host: HTMLElement;
  let requested: ModeratorRow[];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ModeratorsHistoryTableComponent],
      providers: [
        provideFakeI18n({ 'community.moderators.table.actionsFor': 'Actions for {{ name }}' }),
        {
          provide: MiniProfileService,
          useValue: {
            get: (id: string): Observable<{ id: string; firstNames: string; lastNames: string }> =>
              id === 't-1'
                ? of({ id, firstNames: 'Laura', lastNames: 'Gomez' })
                : id === 't-2'
                  ? of({ id, firstNames: 'Mario', lastNames: 'Diaz' })
                  : NEVER,
          },
        },
        {
          provide: RegionalFormatService,
          useValue: { dateTime: (v: string): string => `dt:${v}` },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ModeratorsHistoryTableComponent);
    host = fixture.nativeElement as HTMLElement;
    requested = [];
    fixture.componentInstance.revokeRequested.subscribe((r: ModeratorRow) => requested.push(r));
  });

  function render(rows: ModeratorRow[], canRevoke = true, loading = false): void {
    fixture.componentRef.setInput('rows', rows);
    fixture.componentRef.setInput('canRevoke', canRevoke);
    fixture.componentRef.setInput('loading', loading);
    fixture.detectChanges();
  }

  const text = (): string => host.textContent ?? '';
  const revokeButtons = (): NodeListOf<HTMLButtonElement> =>
    host.querySelectorAll<HTMLButtonElement>('td button[genericButton]');

  it('renders a labelled table with a header per column', () => {
    render([row()]);

    expect(host.querySelector('table')).not.toBeNull();
    for (const key of ['student', 'assignedBy', 'assignedAt', 'expiresAt', 'status', 'reason']) {
      expect(text()).toContain(`community.moderators.table.${key}`);
    }
  });

  it('shows a translated fallback instead of the raw id when the student name is unknown', () => {
    render([row({ studentName: null, studentUserId: UUID })]);

    expect(text()).toContain('community.moderators.table.unknownStudent');
    expect(text()).not.toContain(UUID);
  });

  it('shows — instead of a bold placeholder when assignedBy cannot be resolved or reason is empty', () => {
    render([row({ assignedByUserId: UUID, reason: null })]);

    const emptyCells = host.querySelectorAll('.tpi-empty-cell');
    expect(emptyCells.length).toBeGreaterThanOrEqual(2);
    expect(text()).not.toContain('chat.panel.unknownPerson');
  });

  it('shows the no-expiry text and the formatted date', () => {
    render([row()]);
    expect(text()).toContain('community.moderators.table.noExpiry');
    expect(text()).toContain('dt:2026-10-01T10:00:00Z');
  });

  it('shows each status as visible text', () => {
    render([
      row({ id: 'a', status: 'active' }),
      row({ id: 'b', status: 'revoked', active: false }),
      row({ id: 'c', status: 'expired', active: false }),
    ]);

    expect(text()).toContain('community.moderators.status.active');
    expect(text()).toContain('community.moderators.status.revoked');
    expect(text()).toContain('community.moderators.status.expired');
  });

  it('shows the revocation reason and when it was revoked', () => {
    render([
      row({
        status: 'revoked',
        active: false,
        revocationReason: 'Misconduct',
        revokedAt: '2026-10-05T10:00:00Z',
        revokedByUserId: 't-2',
      }),
    ]);

    expect(text()).toContain('Misconduct');
    expect(text()).toContain('community.moderators.table.revokedByLabel');
    expect(text()).toContain('dt:2026-10-05T10:00:00Z');
  });

  it('resolves the teacher names for assigned by and revoked by', () => {
    render([
      row({
        status: 'revoked',
        active: false,
        revokedAt: '2026-10-05T10:00:00Z',
        revokedByUserId: 't-2',
      }),
    ]);

    expect(text()).toContain('Laura Gomez');
    expect(text()).toContain('Mario Diaz');
  });

  it('offers a direct revoke button only on active rows and emits the row', () => {
    const active = row({ id: 'a' });
    render([active, row({ id: 'b', status: 'revoked', active: false })]);

    expect(host.querySelectorAll('generic-dropdown').length).toBe(0);
    expect(revokeButtons().length).toBe(1);
    expect(revokeButtons()[0]?.getAttribute('aria-label')).toContain('Ana Perez');

    revokeButtons()[0]?.click();
    fixture.detectChanges();

    expect(requested).toEqual([active]);
  });

  it('hides the actions when the user cannot revoke', () => {
    render([row()], false);

    expect(revokeButtons().length).toBe(0);
  });

  it('shows a busy skeleton while loading and no table', () => {
    render([], true, true);

    expect(host.querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(host.querySelector('generic-skeleton')).not.toBeNull();
    expect(host.querySelector('table')).toBeNull();
  });

  it('keeps the rows on screen while refreshing instead of swapping in the skeleton', () => {
    render([row()], true, true);

    expect(host.querySelector('table')).not.toBeNull();
    expect(host.querySelector('generic-skeleton')).toBeNull();
  });

  it('returns undefined for a table row that is not on the page', () => {
    render([row()]);
    const component = fixture.componentInstance as unknown as {
      itemOf(r: { id: string }): ModeratorRow | undefined;
    };

    expect(component.itemOf({ id: 'missing' })).toBeUndefined();
    expect(component.itemOf({ id: 'm-1' })?.studentName).toBe('Ana Perez');
  });

  it('shows the empty state when there is no history', () => {
    render([]);

    expect(host.querySelector('generic-empty-state')).not.toBeNull();
    expect(text()).toContain('community.moderators.table.emptyTitle');
  });

  it('paginates 10 rows per page', () => {
    render(Array.from({ length: 12 }, (_, i) => row({ id: `m-${i}`, studentName: `S${i}` })));

    expect(host.querySelectorAll('tbody tr').length).toBe(10);
    expect(host.querySelector('generic-pagination')).not.toBeNull();
  });
});
