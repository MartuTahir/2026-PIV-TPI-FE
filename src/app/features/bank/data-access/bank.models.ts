export enum TransactionType {
  EARN = 'EARN',
  SPEND = 'SPEND',
}

export interface Balance {
  xp: number;
  coins: number;
  lives: number;
  livesLost: number;
}

export interface Transaction {
  id: string;
  type: TransactionType;
  amount: number;
  description: string;
}
