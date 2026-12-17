export type WarehouseZone =
  | 'Основной склад А'
  | 'Секция Б (Электротехника)'
  | 'Торговый зал'
  | 'Карантин / Брак';

export type UnitType = 'шт' | 'м' | 'кг' | 'л' | 'уп' | 'компл';

export interface Product {
  id: string;
  sku: string;
  barcode: string;
  name: string;
  category: string;
  unit: UnitType;
  quantity: number;
  reserved: number;
  minStock: number;
  costPrice: number;
  sellPrice: number;
  vatRate: 0 | 10 | 20;
  zone: WarehouseZone;
  binLocation: string;
  batchNumber: string;
  serialTracking: boolean;
  warrantyMonths: number;
  supplierId: string;
  specs: string;
  updatedAt: string;
}

export type CounterpartyType = 'supplier' | 'client' | 'both';

export interface Counterparty {
  id: string;
  name: string;
  type: CounterpartyType;
  inn: string;
  phone: string;
  email: string;
  contactPerson: string;
  address: string;
  notes: string;
}

export interface SaleItem {
  productId: string;
  sku: string;
  name: string;
  unit: UnitType;
  qty: number;
  price: number;
  costPrice: number;
  vatRate: number;
}

export type PaymentMethod = 'cash' | 'card' | 'transfer' | 'deferred';
export type SaleStatus = 'completed' | 'pending_payment' | 'returned';

export interface SaleOrder {
  id: string;
  docNumber: string;
  createdAt: string;
  clientId: string;
  clientName: string;
  items: SaleItem[];
  discountPercent: number;
  subtotal: number;
  discountAmount: number;
  totalAmount: number;
  totalCost: number;
  vatAmount: number;
  paymentMethod: PaymentMethod;
  status: SaleStatus;
  manager: string;
  note: string;
}

export type MovementType =
  | 'receipt'
  | 'shipment'
  | 'writeoff'
  | 'transfer'
  | 'inventory_adjust';

export interface StockMovement {
  id: string;
  docNumber: string;
  type: MovementType;
  createdAt: string;
  productId: string;
  productName: string;
  sku: string;
  unit: UnitType;
  qtyDelta: number;
  unitCost: number;
  fromZone?: WarehouseZone;
  toZone?: WarehouseZone;
  counterpartyName?: string;
  reason: string;
  responsible: string;
  batchNumber?: string;
}

export interface AuditLineItem {
  productId: string;
  sku: string;
  name: string;
  unit: UnitType;
  expectedQty: number;
  actualQty: number;
  diff: number;
  costPrice: number;
}

export interface InventoryAuditRecord {
  id: string;
  docNumber: string;
  createdAt: string;
  zone: WarehouseZone | 'Все зоны';
  responsible: string;
  totalItemsChecked: number;
  discrepanciesCount: number;
  netValueDiff: number;
  items: AuditLineItem[];
}

export type AppSection =
  | 'dashboard'
  | 'inventory'
  | 'sales'
  | 'movements'
  | 'counterparties'
  | 'analytics';

export interface WarehouseState {
  products: Product[];
  counterparties: Counterparty[];
  sales: SaleOrder[];
  movements: StockMovement[];
  audits: InventoryAuditRecord[];
}
