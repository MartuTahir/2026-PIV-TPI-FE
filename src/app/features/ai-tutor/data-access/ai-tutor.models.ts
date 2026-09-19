export enum ChatRole {
  USER = 'USER',
  ASSISTANT = 'ASSISTANT',
  SYSTEM = 'SYSTEM',
}

export interface ChatMessage {
  id: string;
  role: ChatRole;
  content: string;
}

export interface AIScoringDimension {
  name: string;
  score: number;
}

export interface AIScore {
  total: number;
  dimensions: AIScoringDimension[];
}
