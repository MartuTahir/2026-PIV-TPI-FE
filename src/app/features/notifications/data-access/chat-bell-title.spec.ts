import {
  chatNotificationAuthorId,
  chatNotificationTitle,
  normalizeChatTitle,
} from './chat-bell-title';

const USER_ID = '123e4567-e89b-12d3-a456-426614174000';

describe('chat bell title', () => {
  it('extracts the sender id from encoded chat titles', () => {
    expect(chatNotificationAuthorId(`chat:direct:${USER_ID}`)).toBe(USER_ID);
  });

  it('formats direct chat titles with the sender name', () => {
    expect(chatNotificationTitle(`chat:direct:${USER_ID}`, 'Ana Paz')).toBe(
      'Ana Paz te envió un mensaje',
    );
  });

  it('formats group chat titles with the sender name', () => {
    expect(chatNotificationTitle(`chat:group:${USER_ID}`, 'Ana Paz')).toBe(
      'Ana Paz publicó en el canal grupal',
    );
  });

  it('uses a neutral fallback when the sender name is unknown', () => {
    expect(chatNotificationTitle(`chat:direct:${USER_ID}`, null)).toBe(
      'Alguien te envió un mensaje',
    );
  });

  it('names an appeal without the student id', () => {
    expect(chatNotificationTitle(`chat:appeals:${USER_ID}`, 'Ana Paz')).toBe(
      'Ana Paz pidió una revisión',
    );
    expect(chatNotificationTitle(`chat:appeals:${USER_ID}`, null)).not.toContain(USER_ID);
  });

  it('names a verdict without saying a new message arrived', () => {
    expect(chatNotificationTitle(`chat:resolution:${USER_ID}`, 'Ana Paz')).toBe(
      'Ana Paz resolvió tu revisión',
    );
    expect(chatNotificationTitle(`chat:direct:${USER_ID}`, 'Ana Paz', 'APPEAL_RESOLUTION')).toBe(
      'Ana Paz resolvió tu revisión',
    );
  });

  it('removes the legacy hardcoded student prefix from chat prose titles only', () => {
    expect(normalizeChatTitle('Alumno: Ana Paz te envió un mensaje')).toBe(
      'Ana Paz te envió un mensaje',
    );
    expect(normalizeChatTitle('Alumno: regularizó inscripción')).toBe(
      'Alumno: regularizó inscripción',
    );
  });
});
