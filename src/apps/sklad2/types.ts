export type CurrencyCode = 'KGS' | 'RUB' | 'USD' | 'EUR' | 'KZT' | 'UZS' | 'CNY' | 'AED';

export type ExchangeRates = Record<CurrencyCode, number>;

export type UserRole = 'owner' | 'manager' | 'storekeeper' | 'accountant';

export interface RolePermissions {
  label: string;
  description: string;
  canEditProducts: boolean;
  canSell: boolean;
  canManageDebts: boolean;
  canManageGoals: boolean;
  canManageDocuments: boolean;
  canManageRoles: boolean;
  canExportSync: boolean;
}

export type Sklad2Section =
  | 'overview'
  | 'inventory'
  | 'added_db'
  | 'sales'
  | 'debts'
  | 'auto_order'
  | 'counterparties'
  | 'reports'
  | 'documents'
  | 'goals'
  | 'chats'
  | 'roles_sync';

export type ProductListViewMode = 'detailed' | 'compact';

export interface Sklad2Product {
  id: string;
  sku: string;
  qrCode: string;
  name: string;
  category: string;
  unit: 'шт' | 'м' | 'кг' | 'л' | 'уп' | 'кор';
  quantity: number;
  minStock: number;
  dailySalesRate: number;
  costPrice: number; // stored in base currency KGS
  sellPrice: number; // stored in base currency KGS
  zone: string;
  supplierId: string;
  specs: string;
  addedAt: string; // ISO datetime
  addedVia: 'manual' | 'qr';
  recommendedReorderDate: string; // YYYY/MM/DD
}

export interface AddedItemDbRecord {
  id: string;
  productId: string;
  sku: string;
  qrPayload: string;
  name: string;
  qtyAdded: number;
  unit: string;
  source: 'manual' | 'qr';
  addedAt: string; // ISO datetime
  recommendedReorderDate: string; // YYYY/MM/DD
  operatorRole: UserRole;
  syncedToMainStock: boolean;
}

export interface DebtRecord {
  id: string;
  direction: 'owed_to_me' | 'i_owe';
  personName: string;
  counterpartyId?: string;
  whatOwed: string;
  amount: number; // in KGS
  paidAmount: number; // in KGS
  exactDate: string; // YYYY/MM/DD
  dueDate: string; // YYYY/MM/DD
  status: 'active' | 'overdue' | 'settled';
  notes: string;
}

export interface ExpenseRecord {
  id: string;
  title: string;
  category: 'Закупка' | 'Аренда' | 'Логистика' | 'Зарплата' | 'Налоги и связь' | 'Прочее';
  amount: number; // in KGS
  date: string; // YYYY-MM-DD
  note: string;
}

export interface Sklad2SaleItem {
  productId: string;
  sku: string;
  name: string;
  unit: string;
  qty: number;
  price: number; // KGS
  costPrice: number; // KGS
}

export interface Sklad2Sale {
  id: string;
  docNumber: string;
  createdAt: string; // ISO
  clientId: string;
  clientName: string;
  items: Sklad2SaleItem[];
  subtotal: number;
  discountPct: number;
  totalAmount: number;
  totalCost: number;
  paymentType: 'cash' | 'card' | 'transfer' | 'debt';
  status: 'completed' | 'returned';
}

export interface Sklad2Counterparty {
  id: string;
  name: string;
  role: 'buyer' | 'seller' | 'both';
  phone: string;
  telegram: string;
  whatsapp: string;
  email: string;
  inn: string;
  address: string;
  notes: string;
}

export interface Sklad2Document {
  id: string;
  docNumber: string;
  type: 'invoice' | 'debt_receipt' | 'purchase_order' | 'act';
  title: string;
  counterpartyName: string;
  date: string; // YYYY/MM/DD
  amount: number; // KGS
  bodyText: string;
}

export interface FinancialGoal {
  id: string;
  title: string;
  category: 'Закупка' | 'Оборудование' | 'Резерв' | 'Расширение';
  targetAmount: number; // KGS
  currentAmount: number; // KGS
  deadline: string; // YYYY/MM/DD
  history: {
    id: string;
    date: string;
    delta: number;
    note: string;
  }[];
}

export interface ChatAttachment {
  kind: 'image' | 'file' | 'audio' | 'doc';
  name: string;
  sizeText: string;
  originalSizeText?: string;
  dataUrl?: string;
}

export interface ChatMessage {
  id: string;
  counterpartyId: string;
  sender: 'me' | 'partner';
  text: string;
  timestamp: string;
  attachment?: string;
  media?: ChatAttachment;
}

export interface AuditRecord2 {
  id: string;
  docNumber: string;
  createdAt: string;
  zone: string;
  totalChecked: number;
  discrepancies: number;
  netDiffKgs: number;
}

export interface OperationHistoryEntry {
  id: string;
  timestamp: string;
  module:
    | 'Склад'
    | 'База QR'
    | 'Продажи'
    | 'Долги'
    | 'Автозакуп'
    | 'Документы'
    | 'Цели'
    | 'Расходы'
    | 'Чаты'
    | 'Инвентаризация'
    | 'Система';
  action: string;
  details: string;
  actorRole: UserRole;
}

export interface AppPermissions {
  contactsGranted: boolean;
  cameraGranted: boolean;
  onboarded: boolean;
}

export type SubscriptionPlan = 'free' | 'pro';

export interface Sklad2State {
  currency: CurrencyCode;
  rates: ExchangeRates;
  activeRole: UserRole;
  subscriptionPlan?: SubscriptionPlan;
  rolePermissions: Record<UserRole, RolePermissions>;
  permissions: AppPermissions;
  products: Sklad2Product[];
  addedDb: AddedItemDbRecord[];
  debts: DebtRecord[];
  expenses: ExpenseRecord[];
  sales: Sklad2Sale[];
  counterparties: Sklad2Counterparty[];
  documents: Sklad2Document[];
  goals: FinancialGoal[];
  messages: ChatMessage[];
  history: OperationHistoryEntry[];
  audits?: AuditRecord2[];
  lastSyncedAt: string;
}
