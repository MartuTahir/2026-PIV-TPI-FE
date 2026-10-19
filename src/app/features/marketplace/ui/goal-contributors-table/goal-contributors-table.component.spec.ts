import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it, beforeEach } from 'vitest';

import { I18nPort } from '../../../../core/i18n';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { textOf } from '../../../../testing/dom.testing';
import { GoalContributor, GoalNonContributor } from '../../data-access/course-goals-manage.models';
import { GoalContributorsTableComponent } from './goal-contributors-table.component';

describe('GoalContributorsTableComponent', () => {
  let component: GoalContributorsTableComponent;
  let fixture: ComponentFixture<GoalContributorsTableComponent>;

  const mockContributors: GoalContributor[] = [
    {
      studentId: 'usr-1',
      displayName: 'Ana Pérez',
      status: 'HELD',
      confirmedAmount: 100,
    },
  ];

  const mockNonContributors: GoalNonContributor[] = [
    {
      studentId: 'usr-2',
      displayName: 'Carlos Gómez',
    },
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [GoalContributorsTableComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();

    fixture = TestBed.createComponent(GoalContributorsTableComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('contributors', mockContributors);
    fixture.componentRef.setInput('nonContributors', mockNonContributors);
    fixture.componentRef.setInput('contributionMode', 'FREE');
    fixture.componentRef.setInput('nonContributorsAvailable', true);
    fixture.detectChanges();
  });

  it('renders contributors tab by default and shows rows', () => {
    expect(component.activeTab()).toBe('contributors');
    expect(component.contributorRows()).toHaveLength(1);
    expect(component.contributorRows()[0]['name']).toBe('Ana Pérez');
    expect(component.contributorRows()[0]['amount']).toBe('100 monedas');
  });

  it('groups the thousands of an amount in the active language (G11)', async () => {
    fixture.componentRef.setInput('contributors', [
      { ...mockContributors[0], confirmedAmount: 123456789 },
    ]);
    expect(component.contributorRows()[0]['amount']).toBe('123.456.789 monedas');

    await TestBed.inject(I18nPort).setLang('en');
    expect(component.contributorRows()[0]['amount']).toMatch(/^123,456,789 /);
  });

  it('omits amount column in FIXED contribution mode', () => {
    fixture.componentRef.setInput('contributionMode', 'FIXED');
    fixture.detectChanges();

    const cols = component.contributorColumns();
    expect(cols.find(c => c.key === 'amount')).toBeUndefined();
  });

  it('shows non-contributors rows when switching tab', () => {
    component.activeTab.set('nonContributors');
    fixture.detectChanges();

    expect(component.nonContributorRows()).toHaveLength(1);
    expect(component.nonContributorRows()[0]['name']).toBe('Carlos Gómez');
  });

  it('shows non-contributors unavailable notice when nonContributorsAvailable is false', () => {
    fixture.componentRef.setInput('nonContributorsAvailable', false);
    component.activeTab.set('nonContributors');
    fixture.detectChanges();

    expect(textOf(fixture)).toContain('Servicio de cursos no disponible');
  });
});
