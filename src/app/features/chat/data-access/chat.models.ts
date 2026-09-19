export enum ChannelType {
  COURSE = 'COURSE',
  DIRECT = 'DIRECT',
}

export enum ModerationSeverity {
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
}

export interface Channel {
  id: string;
  name: string;
  type: ChannelType;
}

export interface ChatMessage {
  id: string;
  channelId: string;
  content: string;
  authorId: string;
  createdAt: string;
}
