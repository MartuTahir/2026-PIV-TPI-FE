import { notificationVisual } from './notification-visual';

describe('notificationVisual', () => {
  it('gives each known category its own icon and tone', () => {
    expect(notificationVisual('CHAT')).toEqual({ icon: 'chat', tone: 'info' });
    expect(notificationVisual('CHALLENGES')).toEqual({ icon: 'swords', tone: 'accent' });
  });

  it('falls back to the bell for unknown or missing categories', () => {
    expect(notificationVisual('CUSTOM_ADMIN')).toEqual({ icon: 'bell', tone: 'neutral' });
    expect(notificationVisual(null)).toEqual({ icon: 'bell', tone: 'neutral' });
  });
});
