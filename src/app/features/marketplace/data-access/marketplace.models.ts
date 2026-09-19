export enum ItemType {
  LIFE = 'LIFE',
  EQUIPMENT = 'EQUIPMENT',
}

export enum AuctionStatus {
  ACTIVE = 'ACTIVE',
  CLOSED = 'CLOSED',
}

export interface CatalogItem {
  id: string;
  name: string;
  type: ItemType;
  price: number;
}

export interface Auction {
  id: string;
  itemId: string;
  status: AuctionStatus;
}

export interface Bid {
  id: string;
  auctionId: string;
  amount: number;
}

export interface InventoryItem {
  id: string;
  itemId: string;
  quantity: number;
}
