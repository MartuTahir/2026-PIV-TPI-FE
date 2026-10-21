import { LiveAnnouncer } from '@angular/cdk/a11y';
import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GenericPagination } from '@2026-p4-fe/ui';

import { AnnouncePaginationDirective } from './pagination-announcer.directive';

@Component({
  selector: 'app-pagination-host',
  imports: [GenericPagination, AnnouncePaginationDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <generic-pagination
      appAnnouncePagination
      showingLabel="Mostrando"
      ofLabel="de"
      noun="desafíos"
      [total]="total()"
      [(page)]="page"
      [(pageSize)]="pageSize"
    />
  `,
})
class HostComponent {
  readonly total = signal(87);
  readonly page = signal(0);
  readonly pageSize = signal(12);
}

describe('AnnouncePaginationDirective', () => {
  let fixture: ComponentFixture<HostComponent>;
  let host: HostComponent;
  let announce: ReturnType<typeof vi.fn>;

  async function flush(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(async () => {
    announce = vi.fn().mockResolvedValue(undefined);
    await TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [{ provide: LiveAnnouncer, useValue: { announce } }],
    }).compileComponents();
    fixture = TestBed.createComponent(HostComponent);
    host = fixture.componentInstance;
    await flush();
  });

  it('stays silent on the first render', () => {
    expect(announce).not.toHaveBeenCalled();
  });

  it('announces the range, once and politely, when the page changes', async () => {
    host.page.set(1);
    await flush();

    expect(announce).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenCalledWith('Mostrando 13–24 de 87 desafíos', 'polite');
  });

  it('announces the last, shorter page with its real end', async () => {
    host.page.set(7);
    await flush();

    expect(announce).toHaveBeenCalledWith('Mostrando 85–87 de 87 desafíos', 'polite');
  });

  it('announces again when the page size changes', async () => {
    host.pageSize.set(24);
    await flush();

    expect(announce).toHaveBeenCalledTimes(1);
    expect(announce.mock.calls[0][0]).toContain('1–24');
  });

  it('does not speak when only the total changes (the data arriving)', async () => {
    host.total.set(200);
    await flush();

    expect(announce).not.toHaveBeenCalled();
  });
});
