import { AdminErrorNotificationService } from './admin-error-notification.service';
import { ErrorApi } from './error-api.model';

const testBadRequest: ErrorApi = {
  timestamp: '2026-09-22T00:00:00Z',
  status: 400,
  error: 'Bad Request',
  message: 'Invalid parameter value',
};

const testNotFound: ErrorApi = {
  timestamp: '2026-09-22T00:00:00Z',
  status: 404,
  error: 'Not Found',
  message: 'Parameter key does not exist',
};

describe('AdminErrorNotificationService', () => {
  let service: AdminErrorNotificationService;

  beforeEach(() => {
    service = new AdminErrorNotificationService();
  });

  it('initializes with empty notifications and null activeError', () => {
    expect(service.notifications()).toEqual([]);
    expect(service.activeError()).toBeNull();
  });

  it('adds an error notification from an ErrorApi object and updates activeError', () => {
    service.showError(testBadRequest);

    const notifications = service.notifications();
    expect(notifications.length).toBe(1);
    expect(notifications[0]?.type).toBe('error');
    expect(notifications[0]?.title).toBe('Bad Request');
    expect(notifications[0]?.message).toBe(testBadRequest.message);
    expect(notifications[0]?.status).toBe(400);
    expect(service.activeError()).toBe(notifications[0] ?? null);
  });

  it('allows overriding the title when showing an ErrorApi', () => {
    service.showError(testNotFound, 'Custom Not Found Title');

    const notif = service.notifications()[0];
    expect(notif?.title).toBe('Custom Not Found Title');
    expect(notif?.status).toBe(404);
  });

  it('adds an error notification from a string message', () => {
    service.showError('Something went wrong');

    const notifications = service.notifications();
    expect(notifications.length).toBe(1);
    expect(notifications[0]?.type).toBe('error');
    expect(notifications[0]?.title).toBe('Error');
    expect(notifications[0]?.message).toBe('Something went wrong');
    expect(notifications[0]?.status).toBeUndefined();
    expect(service.activeError()).toBe(notifications[0] ?? null);
  });

  it('adds a success notification without triggering activeError', () => {
    service.showSuccess('Operation completed successfully', 'Saved');

    const notifications = service.notifications();
    expect(notifications.length).toBe(1);
    expect(notifications[0]?.type).toBe('success');
    expect(notifications[0]?.title).toBe('Saved');
    expect(notifications[0]?.message).toBe('Operation completed successfully');
    expect(service.activeError()).toBeNull();
  });

  it('adds warning and info notifications', () => {
    service.showWarning('Parameter is deprecated');
    service.showInfo('Maintenance scheduled at midnight');

    const notifications = service.notifications();
    expect(notifications.length).toBe(2);
    expect(notifications[0]?.type).toBe('warning');
    expect(notifications[1]?.type).toBe('info');
    expect(service.activeError()).toBeNull();
  });

  it('dismisses a notification by ID and updates activeError accordingly', () => {
    service.showError(testBadRequest);
    service.showSuccess('Success message');

    expect(service.notifications().length).toBe(2);
    const errorId = service.notifications()[0]?.id ?? '';

    service.dismiss(errorId);

    expect(service.notifications().length).toBe(1);
    expect(service.notifications()[0]?.type).toBe('success');
    expect(service.activeError()).toBeNull();
  });

  it('projects the most recent error in activeError when multiple errors are present (LIFO)', () => {
    service.showError(testBadRequest);
    service.showError(testNotFound);

    expect(service.notifications().length).toBe(2);
    expect(service.activeError()?.title).toBe('Not Found');
    expect(service.activeError()?.status).toBe(404);
  });

  it('caps the active notifications to MAX_NOTIFICATIONS buffer limit', () => {
    for (let i = 1; i <= 8; i++) {
      service.showInfo(`Notification ${i}`);
    }

    expect(service.notifications().length).toBe(5);
    expect(service.notifications()[0]?.message).toBe('Notification 4');
    expect(service.notifications()[4]?.message).toBe('Notification 8');
  });

  it('clears all active notifications', () => {
    service.showError(testBadRequest);
    service.showSuccess('Completed');
    service.showWarning('Attention');

    expect(service.notifications().length).toBe(3);

    service.clear();

    expect(service.notifications()).toEqual([]);
    expect(service.activeError()).toBeNull();
  });
});
