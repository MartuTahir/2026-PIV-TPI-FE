export enum NotificationType {
  SYSTEM = 'SYSTEM',
  COURSE = 'COURSE',
  SOCIAL = 'SOCIAL',
}

export interface Notification {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  read: boolean;
}
