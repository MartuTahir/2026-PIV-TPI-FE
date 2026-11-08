import { notificationVisual } from './notification-visual';

describe('notificationVisual', () => {
  it('gives each known category its own icon and tone', () => {
    expect(notificationVisual('CHAT')).toEqual({ icon: 'chat', tone: 'info' });
    expect(notificationVisual('CHALLENGES')).toEqual({ icon: 'swords', tone: 'accent' });
  });

  it('shows community notices with the users icon, by code or Spanish alias', () => {
    expect(notificationVisual('COMMUNITY')).toEqual({ icon: 'users', tone: 'info' });
    expect(notificationVisual('comunidad')).toEqual({ icon: 'users', tone: 'info' });
  });

  it('falls back to the bell for unknown or missing categories', () => {
    expect(notificationVisual('CUSTOM_ADMIN')).toEqual({ icon: 'bell', tone: 'neutral' });
    expect(notificationVisual(null)).toEqual({ icon: 'bell', tone: 'neutral' });
  });
});
