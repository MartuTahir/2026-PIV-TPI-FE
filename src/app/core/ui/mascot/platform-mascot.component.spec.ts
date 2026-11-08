import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { MascotKind } from '../../mascot/mascot.models';
import { MascotComponent } from './mascot.component';
import { PlatformMascotComponent } from './platform-mascot.component';

@Component({
  imports: [PlatformMascotComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-platform-mascot [kind]="kind()" mood="oops" inline />
  `,
})
class HostComponent {
  readonly kind = signal<MascotKind>('ROBOT');
}

describe('PlatformMascotComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('draws the robot for the ROBOT kind', async () => {
    const fixture = TestBed.createComponent(HostComponent);
    await fixture.whenStable();

    const robot = (fixture.nativeElement as HTMLElement).querySelector('app-mascot');
    expect(robot).not.toBeNull();
  });

  it('draws nothing for NONE', async () => {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.componentInstance.kind.set('NONE');
    await fixture.whenStable();

    expect((fixture.nativeElement as HTMLElement).querySelector('app-mascot')).toBeNull();
  });

  it('forwards the mood and the inline flag to the robot it draws', async () => {
    const fixture = TestBed.createComponent(HostComponent);
    await fixture.whenStable();

    const robot = fixture.debugElement.query(
      element => element.componentInstance instanceof MascotComponent,
    ).componentInstance as MascotComponent;
    expect(robot.mood()).toBe('oops');
    expect(robot.inline()).toBe(true);
  });

  it('forwards lookAtField to the robot and ignores it when there is none', async () => {
    const fixture = TestBed.createComponent(HostComponent);
    await fixture.whenStable();
    const wrapper = fixture.debugElement.query(
      element => element.componentInstance instanceof PlatformMascotComponent,
    ).componentInstance as PlatformMascotComponent;
    const robot = fixture.debugElement.query(
      element => element.componentInstance instanceof MascotComponent,
    ).componentInstance as MascotComponent;
    const spy = vi.spyOn(robot, 'lookAtField').mockImplementation(() => undefined);
    const field = document.createElement('input');

    wrapper.lookAtField(field);
    expect(spy).toHaveBeenCalledWith(field);

    fixture.componentInstance.kind.set('NONE');
    await fixture.whenStable();
    expect(() => wrapper.lookAtField(field)).not.toThrow();
  });
});
