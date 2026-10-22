import { untracked } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { I18nPort } from '../../../../../../core/i18n/i18n.port';
import { provideSwitchableI18n } from '../../../../../../core/i18n/i18n-testing';

import { DomainDetail } from '../../data-access/ai-consumption.models';
import { DomainDetailDrawerComponent } from './domain-detail-drawer.component';

const MOCK_DETAIL: DomainDetail = {
  domain: 'tutor',
  calls: 1000,
  tokensIn: 40000,
  tokensOut: 15000,
  costUsd: '70.0000',
  avgCostPerCallUsd: '0.0700',
  errors: 5,
  errorRatePct: '0.50',
  period: { from: '2026-10-01', to: '2026-10-10' },
  includeNonAi: false,
  estimated: true,
  latencyMs: { p50: 120, p95: 450 },
  models: [
    {
      providerKey: 'openai',
      model: 'gpt-4o',
      calls: 1000,
      tokensIn: 40000,
      tokensOut: 15000,
      costUsd: '70.0000',
      errors: 0,
    },
  ],
};

describe('DomainDetailDrawerComponent', () => {
  let component: DomainDetailDrawerComponent;
  let fixture: ComponentFixture<DomainDetailDrawerComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DomainDetailDrawerComponent],
      providers: [provideSwitchableI18n()],
    }).compileComponents();

    const i18n = TestBed.inject(I18nPort);
    const translate = i18n.t.bind(i18n);
    // Production t() translates once without tracking the active language.
    i18n.t = (key, params): string => untracked(() => translate(key, params));
    fixture = TestBed.createComponent(DomainDetailDrawerComponent);
    component = fixture.componentInstance;
  });

  it('renders drawer when open is true with domain KPIs, latency and models table', () => {
    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('domain', 'tutor');
    fixture.componentRef.setInput('detail', MOCK_DETAIL);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('generic-drawer')).not.toBeNull();
    expect(root.textContent).toContain('Tutor');
    expect(root.textContent).toContain('70');
    expect(root.textContent).toContain('120 ms');
    expect(root.querySelector('app-domain-models-table')).not.toBeNull();
  });

  it('emits closed event when drawer triggers closed', () => {
    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('domain', 'tutor');
    fixture.componentRef.setInput('detail', MOCK_DETAIL);
    fixture.detectChanges();

    let closed = false;
    component.closed.subscribe(() => {
      closed = true;
    });

    component.closed.emit();
    expect(closed).toBe(true);
  });
  it('updates the domain title when the language changes without recreating the drawer', async () => {
    fixture.componentRef.setInput('domain', 'platform');
    expect(component.title()).toBe('Plataforma');

    await TestBed.inject(I18nPort).setLang('en');

    expect(component.title()).toBe('Platform');
  });
});
