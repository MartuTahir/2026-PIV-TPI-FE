import { signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import type { RecoveryPool } from '../../data-access/recovery/recovery.models';
import { RecoveryStore } from '../../data-access/recovery/recovery.store';
import { RecoveryDrawerComponent } from './recovery-drawer.component';

const SECTION_ID = 'section-1';
const POOL = { jobs: [], rotation: [], candidates: [] } as unknown as RecoveryPool;

describe('RecoveryDrawerComponent — a failed read or action is told', () => {
  const error = signal<string | null>(null);
  const pools = signal<ReadonlyMap<string, RecoveryPool>>(new Map());
  const loadPool = vi.fn<(sectionId: string) => void>();
  let fixture: ComponentFixture<RecoveryDrawerComponent>;

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  function query(selector: string): Element | null {
    return (fixture.nativeElement as HTMLElement).querySelector(selector);
  }

  beforeEach(async () => {
    error.set(null);
    pools.set(new Map());
    loadPool.mockReset();
    await TestBed.configureTestingModule({
      imports: [RecoveryDrawerComponent],
      providers: [
        provideSpanishI18n(),
        {
          provide: RecoveryStore,
          useValue: {
            error,
            loadPool,
            poolFor: (sectionId: string): RecoveryPool | undefined => pools().get(sectionId),
            newChallenge: vi.fn(),
            resume: vi.fn(),
            defer: vi.fn(),
          },
        },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(RecoveryDrawerComponent);
    fixture.componentRef.setInput('sectionId', SECTION_ID);
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
  });

  it('shows the spinner while the pool loads and there is no failure', () => {
    expect(query('generic-spinner')).not.toBeNull();
    expect(query('generic-callout')).toBeNull();
  });

  it('replaces the spinner with the failure when the pool never loads', () => {
    error.set('No se pudo completar la recuperación.');
    fixture.detectChanges();

    expect(query('generic-spinner')).toBeNull();
    expect(query('generic-callout')).not.toBeNull();
    expect(text()).toContain('No se pudo completar la recuperación.');
  });

  it('reads the pool again from the retry action', () => {
    error.set('No se pudo completar la recuperación.');
    fixture.detectChanges();
    loadPool.mockClear();

    fixture.componentInstance.retry();

    expect(loadPool).toHaveBeenCalledWith(SECTION_ID);
  });

  it('keeps the pool visible and tells the failure of an action over it', () => {
    pools.set(new Map([[SECTION_ID, POOL]]));
    error.set('No se pudo completar la recuperación.');
    fixture.detectChanges();

    expect(query('generic-spinner')).toBeNull();
    expect(query('.recovery-block')).not.toBeNull();
    expect(text()).toContain('No se pudo completar la recuperación.');
  });
});
