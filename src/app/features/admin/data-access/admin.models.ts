export interface GlobalParameter {
  key: string;
  value: string;
  description: string;
}

export interface LlmProvider {
  id: string;
  name: string;
  enabled: boolean;
}

export interface AuditEntry {
  id: string;
  action: string;
  timestamp: string;
}
