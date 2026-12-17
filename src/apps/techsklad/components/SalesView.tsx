import { useMemo, useState } from 'react';
import {
  Check,
  Download,
  FileText,
  Minus,
  Plus,
  Printer,
  RotateCcw,
  Search,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import { CreateSaleInput } from '../store/useWarehouseStore';
import { Counterparty, PaymentMethod, Product, SaleOrder } from '../types/inventory';
import {
  downloadCsv,
  formatCurrency,
  formatDateFull,
  formatDateTime,
  formatNumber,
} from '../utils/formatters';

interface SalesViewProps {
  products: Product[];
  counterparties: Counterparty[];
  sales: SaleOrder[];
  onCreateSale: (input: CreateSaleInput) => { ok: boolean; error?: string; sale?: SaleOrder };
  onMarkPaid: (saleId: string) => void;
  onReturnSale: (saleId: string) => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

interface CartLine {
  productId: string;
  qty: number;
  price: number;
}

const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  transfer: 'Безнал (р/с)',
  card: 'Банковская карта',
  cash: 'Наличные',
  deferred: 'Отсрочка платежа',
};

export function SalesView({
  products,
  counterparties,
  sales,
  onCreateSale,
  onMarkPaid,
  onReturnSale,
  onNotify,
}: SalesViewProps) {
  const [activeTab, setActiveTab] = useState<'pos' | 'journal'>('pos');
  const [catalogSearch, setCatalogSearch] = useState('');
  const [journalSearch, setJournalSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'completed' | 'pending_payment' | 'returned'>('all');

  const clients = useMemo(
    () => counterparties.filter((c) => c.type === 'client' || c.type === 'both'),
    [counterparties]
  );

  const [cart, setCart] = useState<CartLine[]>([]);
  const [clientId, setClientId] = useState<string>(clients[0]?.id || '');
  const [discountPercent, setDiscountPercent] = useState<number>(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('transfer');
  const [manager, setManager] = useState('Ержигит Т.');
  const [note, setNote] = useState('');
  const [invoiceSale, setInvoiceSale] = useState<SaleOrder | null>(null);

  const availableProducts = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    return products.filter((p) => {
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q)
      );
    });
  }, [products, catalogSearch]);

  const addToCart = (product: Product) => {
    const freeStock = product.quantity - product.reserved;
    if (freeStock <= 0) {
      onNotify('error', `Нет свободного остатка по позиции «${product.name}»`);
      return;
    }
    setCart((prev) => {
      const existing = prev.find((l) => l.productId === product.id);
      if (existing) {
        if (existing.qty + 1 > freeStock) {
          onNotify('error', `Достигнут лимит свободного остатка (${freeStock} ${product.unit})`);
          return prev;
        }
        return prev.map((l) => (l.productId === product.id ? { ...l, qty: l.qty + 1 } : l));
      }
      return [...prev, { productId: product.id, qty: 1, price: product.sellPrice }];
    });
  };

  const updateCartLine = (productId: string, patch: Partial<CartLine>) => {
    const prod = products.find((p) => p.id === productId);
    const freeStock = prod ? prod.quantity - prod.reserved : 0;
    setCart((prev) =>
      prev.map((l) => {
        if (l.productId !== productId) return l;
        const nextQty =
          patch.qty !== undefined ? Math.max(1, Math.min(freeStock || 1, patch.qty)) : l.qty;
        return { ...l, ...patch, qty: nextQty };
      })
    );
  };

  const removeFromCart = (productId: string) => {
    setCart((prev) => prev.filter((l) => l.productId !== productId));
  };

  const cartSummary = useMemo(() => {
    let subtotal = 0;
    let totalCost = 0;
    let vatAmount = 0;

    for (const line of cart) {
      const prod = products.find((p) => p.id === line.productId);
      if (!prod) continue;
      subtotal += line.qty * line.price;
      totalCost += line.qty * prod.costPrice;
      const netLine = line.qty * line.price * (1 - discountPercent / 100);
      vatAmount += Math.round((netLine * prod.vatRate) / (100 + prod.vatRate));
    }
    const discountAmount = Math.round((subtotal * discountPercent) / 100);
    const total = Math.max(0, subtotal - discountAmount);
    const profit = total - totalCost;
    const margin = total > 0 ? (profit / total) * 100 : 0;

    return { subtotal, discountAmount, total, totalCost, vatAmount, profit, margin };
  }, [cart, products, discountPercent]);

  const handleCheckout = (e: React.FormEvent) => {
    e.preventDefault();
    const res = onCreateSale({
      clientId: clientId || clients[0]?.id || '',
      items: cart,
      discountPercent,
      paymentMethod,
      status: paymentMethod === 'deferred' ? 'pending_payment' : 'completed',
      manager,
      note,
    });

    if (!res.ok) {
      onNotify('error', res.error || 'Не удалось оформить продажу');
      return;
    }

    onNotify('success', `Накладная ${res.sale?.docNumber} проведена, остатки списаны`);
    setCart([]);
    setDiscountPercent(0);
    setNote('');
    if (res.sale) {
      setInvoiceSale(res.sale);
    }
  };

  const filteredSales = useMemo(() => {
    const q = journalSearch.trim().toLowerCase();
    return sales.filter((s) => {
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (!q) return true;
      return (
        s.docNumber.toLowerCase().includes(q) ||
        s.clientName.toLowerCase().includes(q) ||
        s.items.some((i) => i.name.toLowerCase().includes(q) || i.sku.toLowerCase().includes(q))
      );
    });
  }, [sales, journalSearch, statusFilter]);

  const handleExportSalesCsv = () => {
    downloadCsv(
      `prodazhi_${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Документ',
        'Дата',
        'Покупатель',
        'Позиций',
        'Сумма без скидки',
        'Скидка %',
        'Итого',
        'Себестоимость',
        'Прибыль',
        'Оплата',
        'Статус',
      ],
      filteredSales.map((s) => [
        s.docNumber,
        formatDateTime(s.createdAt),
        s.clientName,
        s.items.length,
        s.subtotal,
        s.discountPercent,
        s.totalAmount,
        s.totalCost,
        s.totalAmount - s.totalCost,
        PAYMENT_LABELS[s.paymentMethod],
        s.status === 'completed' ? 'Оплачен' : s.status === 'pending_payment' ? 'Ожидает оплаты' : 'Возврат',
      ])
    );
    onNotify('success', 'Журнал продаж выгружен в CSV');
  };

  return (
    <div className="space-y-5">
      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg">
          <button
            type="button"
            onClick={() => setActiveTab('pos')}
            className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'pos'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Рабочее место продаж (POS)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('journal')}
            className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'journal'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Журнал накладных ({sales.length})
          </button>
        </div>

        {activeTab === 'journal' && (
          <button
            type="button"
            onClick={handleExportSalesCsv}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Экспорт продаж CSV
          </button>
        )}
      </div>

      {activeTab === 'pos' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Product Picker */}
          <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            <div className="p-4 border-b border-slate-100 dark:border-slate-800">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={catalogSearch}
                  onChange={(e) => setCatalogSearch(e.target.value)}
                  placeholder="Быстрый подбор по артикулу, названию или штрихкоду..."
                  className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[600px] overflow-y-auto">
              {availableProducts.map((p) => {
                const free = p.quantity - p.reserved;
                const inCart = cart.find((c) => c.productId === p.id);
                return (
                  <div
                    key={p.id}
                    className="px-4 py-3 flex items-center justify-between gap-4 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {p.name}
                      </div>
                      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        <span className="font-mono">{p.sku}</span>
                        <span aria-hidden="true">·</span>
                        <span>Ячейка {p.binLocation}</span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={`font-mono tabular-nums ${
                            free <= 0
                              ? 'text-red-600 dark:text-red-400'
                              : free <= p.minStock
                                ? 'text-amber-700 dark:text-amber-400'
                                : 'text-emerald-700 dark:text-emerald-400'
                          }`}
                        >
                          Доступно: {free} {p.unit}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right font-mono tabular-nums">
                        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {formatCurrency(p.sellPrice)}
                        </div>
                        <div className="text-[11px] text-slate-400">за 1 {p.unit}</div>
                      </div>
                      <button
                        type="button"
                        disabled={free <= 0}
                        onClick={() => addToCart(p)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                          free <= 0
                            ? 'bg-slate-100 dark:bg-slate-800 text-slate-400 cursor-not-allowed'
                            : inCart
                              ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800'
                              : 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-white'
                        }`}
                      >
                        {inCart ? `В чеке (${inCart.qty})` : 'Добавить'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: Order Builder */}
          <form
            onSubmit={handleCheckout}
            className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShoppingBag className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Формирование расходной накладной
                </h2>
              </div>
              {cart.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCart([])}
                  className="text-xs text-slate-500 hover:text-red-600 dark:hover:text-red-400"
                >
                  Очистить
                </button>
              )}
            </div>

            <div className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="sm:col-span-2">
                  <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Покупатель / Контрагент
                  </label>
                  <select
                    value={clientId}
                    onChange={(e) => setClientId(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                  >
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Способ оплаты
                  </label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                  >
                    {Object.entries(PAYMENT_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Скидка (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    value={discountPercent}
                    onChange={(e) =>
                      setDiscountPercent(Math.max(0, Math.min(50, Number(e.target.value) || 0)))
                    }
                    className="w-full px-3 py-2 font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              {/* Cart Lines */}
              <div className="border border-slate-200 dark:border-slate-800 rounded-lg divide-y divide-slate-100 dark:divide-slate-800">
                {cart.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-400">
                    Выберите товары из списка слева для добавления в документ.
                  </div>
                ) : (
                  cart.map((line) => {
                    const prod = products.find((p) => p.id === line.productId);
                    if (!prod) return null;
                    return (
                      <div key={line.productId} className="p-3 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                              {prod.name}
                            </div>
                            <div className="font-mono text-[11px] text-slate-400">{prod.sku}</div>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeFromCart(line.productId)}
                            className="text-slate-400 hover:text-red-600 p-0.5"
                            aria-label="Удалить из чека"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <div className="inline-flex items-center border border-slate-200 dark:border-slate-700 rounded-md">
                            <button
                              type="button"
                              onClick={() => updateCartLine(line.productId, { qty: line.qty - 1 })}
                              className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <input
                              type="number"
                              min={1}
                              max={prod.quantity - prod.reserved}
                              value={line.qty}
                              onChange={(e) =>
                                updateCartLine(line.productId, { qty: Number(e.target.value) || 1 })
                              }
                              className="w-14 text-center font-mono text-xs bg-transparent text-slate-900 dark:text-slate-100 focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => updateCartLine(line.productId, { qty: line.qty + 1 })}
                              className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>

                          <div className="flex items-center gap-2">
                            <input
                              type="number"
                              min={0}
                              value={line.price}
                              onChange={(e) =>
                                updateCartLine(line.productId, {
                                  price: Math.max(0, Number(e.target.value) || 0),
                                })
                              }
                              className="w-24 px-2 py-1 text-right font-mono text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded"
                              aria-label="Цена за единицу"
                            />
                            <span className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100 tabular-nums w-24 text-right">
                              {formatCurrency(line.qty * line.price)}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Ответственный
                  </label>
                  <input
                    type="text"
                    value={manager}
                    onChange={(e) => setManager(e.target.value)}
                    className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Примечание
                  </label>
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Номер счета / доставка"
                    className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              {/* Totals */}
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-1.5 text-xs">
                <div className="flex justify-between text-slate-500 dark:text-slate-400">
                  <span>Подытог</span>
                  <span className="font-mono tabular-nums">{formatCurrency(cartSummary.subtotal)}</span>
                </div>
                {cartSummary.discountAmount > 0 && (
                  <div className="flex justify-between text-amber-700 dark:text-amber-400">
                    <span>Скидка ({discountPercent}%)</span>
                    <span className="font-mono tabular-nums">
                      -{formatCurrency(cartSummary.discountAmount)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between text-slate-500 dark:text-slate-400">
                  <span>В том числе НДС</span>
                  <span className="font-mono tabular-nums">{formatCurrency(cartSummary.vatAmount)}</span>
                </div>
                <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                  <span>Расчетная прибыль / маржа</span>
                  <span className="font-mono tabular-nums">
                    {formatCurrency(cartSummary.profit)} ({formatNumber(cartSummary.margin, 1)}%)
                  </span>
                </div>
                <div className="flex justify-between items-baseline pt-2 border-t border-slate-100 dark:border-slate-800 text-base font-semibold text-slate-900 dark:text-slate-100">
                  <span>Итого к оплате</span>
                  <span className="font-mono text-xl tabular-nums">
                    {formatCurrency(cartSummary.total)}
                  </span>
                </div>
              </div>

              <button
                type="submit"
                disabled={cart.length === 0}
                className="w-full py-2.5 px-4 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-400 transition-colors"
              >
                Провести отгрузку и списать остатки
              </button>
            </div>
          </form>
        </div>
      ) : (
        /* Journal Tab */
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[220px] max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={journalSearch}
                onChange={(e) => setJournalSearch(e.target.value)}
                placeholder="Поиск по номеру РН, клиенту, товару..."
                className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              {(
                [
                  ['all', 'Все'],
                  ['completed', 'Оплачены'],
                  ['pending_payment', 'Ожидают оплаты'],
                  ['returned', 'Возвраты'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setStatusFilter(key)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    statusFilter === key
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    <th className="py-3 px-4">Документ / Дата</th>
                    <th className="py-3 px-4">Покупатель</th>
                    <th className="py-3 px-4">Состав</th>
                    <th className="py-3 px-4">Оплата / Статус</th>
                    <th className="py-3 px-4 text-right">Сумма</th>
                    <th className="py-3 px-4 text-right">Прибыль</th>
                    <th className="py-3 px-4 text-right">Действия</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                  {filteredSales.map((s) => {
                    const profit = s.totalAmount - s.totalCost;
                    const statusLabel =
                      s.status === 'completed'
                        ? 'Оплачен'
                        : s.status === 'pending_payment'
                          ? 'Ожидает оплаты'
                          : 'Возврат';
                    const statusColor =
                      s.status === 'completed'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : s.status === 'pending_payment'
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-red-600 dark:text-red-400';

                    return (
                      <tr
                        key={s.id}
                        className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="font-mono font-medium text-slate-900 dark:text-slate-100">
                            {s.docNumber}
                          </div>
                          <div className="font-mono text-xs text-slate-400">
                            {formatDateTime(s.createdAt)}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-900 dark:text-slate-100">
                            {s.clientName}
                          </div>
                          {s.note && (
                            <div className="text-xs text-slate-400 truncate max-w-[240px]">
                              {s.note}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300">
                          {s.items.length} поз. ·{' '}
                          {s.items.map((i) => `${i.sku} (${i.qty} ${i.unit})`).slice(0, 2).join(', ')}
                          {s.items.length > 2 ? '…' : ''}
                        </td>
                        <td className="py-3 px-4 text-xs whitespace-nowrap">
                          <div className={`font-medium ${statusColor}`}>{statusLabel}</div>
                          <div className="text-slate-400">{PAYMENT_LABELS[s.paymentMethod]}</div>
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums whitespace-nowrap">
                          {formatCurrency(s.totalAmount)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs text-emerald-700 dark:text-emerald-400 tabular-nums whitespace-nowrap">
                          {s.status === 'returned' ? '—' : formatCurrency(profit)}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setInvoiceSale(s)}
                              title="Накладная / Печать"
                              className="p-1.5 rounded-md text-slate-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/40"
                            >
                              <FileText className="w-4 h-4" />
                            </button>
                            {s.status === 'pending_payment' && (
                              <button
                                type="button"
                                onClick={() => {
                                  onMarkPaid(s.id);
                                  onNotify('success', `Оплата по ${s.docNumber} подтверждена`);
                                }}
                                title="Подтвердить оплату"
                                className="p-1.5 rounded-md text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                              >
                                <Check className="w-4 h-4" />
                              </button>
                            )}
                            {s.status !== 'returned' && (
                              <button
                                type="button"
                                onClick={() => {
                                  onReturnSale(s.id);
                                  onNotify(
                                    'success',
                                    `Возврат по ${s.docNumber} проведен, товары возвращены на склад`
                                  );
                                }}
                                title="Оформить возврат"
                                className="p-1.5 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                              >
                                <RotateCcw className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Printable Delivery Note / Invoice Modal */}
      {invoiceSale && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-3xl w-full max-h-[92vh] overflow-y-auto shadow-2xl">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between no-print">
              <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Печатная форма документа {invoiceSale.docNumber}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Печать / Сохранить PDF
                </button>
                <button
                  type="button"
                  onClick={() => setInvoiceSale(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-8 space-y-6 printable-document text-slate-900 dark:text-slate-100">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-300 dark:border-slate-700 pb-4">
                <div>
                  <div className="text-lg font-bold">Товарная накладная № {invoiceSale.docNumber}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    от {formatDateFull(invoiceSale.createdAt)} · Оформлено: {invoiceSale.manager}
                  </div>
                </div>
                <div className="text-right text-xs">
                  <div className="font-semibold">ТехСклад (Складской терминал №1)</div>
                  <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                    Способ оплаты: {PAYMENT_LABELS[invoiceSale.paymentMethod]}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 text-xs">
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block">Грузоотправитель:</span>
                  <span className="font-medium block mt-0.5">ТехСклад, Основной логистический узел</span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block">Грузополучатель / Покупатель:</span>
                  <span className="font-medium block mt-0.5">{invoiceSale.clientName}</span>
                </div>
              </div>

              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-y border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50">
                    <th className="py-2 px-2">№</th>
                    <th className="py-2 px-2">Артикул</th>
                    <th className="py-2 px-2">Наименование ТМЦ</th>
                    <th className="py-2 px-2 text-right">Кол-во</th>
                    <th className="py-2 px-2 text-right">Цена</th>
                    <th className="py-2 px-2 text-right">Сумма</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {invoiceSale.items.map((item, idx) => (
                    <tr key={item.productId}>
                      <td className="py-2 px-2 font-mono">{idx + 1}</td>
                      <td className="py-2 px-2 font-mono">{item.sku}</td>
                      <td className="py-2 px-2">{item.name}</td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums">
                        {item.qty} {item.unit}
                      </td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums">
                        {formatCurrency(item.price)}
                      </td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums font-medium">
                        {formatCurrency(item.qty * item.price)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="flex justify-end">
                <div className="w-64 space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Сумма без скидки:</span>
                    <span className="font-mono tabular-nums">{formatCurrency(invoiceSale.subtotal)}</span>
                  </div>
                  {invoiceSale.discountAmount > 0 && (
                    <div className="flex justify-between">
                      <span className="text-slate-500">Скидка ({invoiceSale.discountPercent}%):</span>
                      <span className="font-mono tabular-nums">
                        -{formatCurrency(invoiceSale.discountAmount)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-slate-500">В т.ч. НДС:</span>
                    <span className="font-mono tabular-nums">{formatCurrency(invoiceSale.vatAmount)}</span>
                  </div>
                  <div className="flex justify-between pt-2 border-t border-slate-300 dark:border-slate-700 text-sm font-bold">
                    <span>Итого к оплате:</span>
                    <span className="font-mono tabular-nums">{formatCurrency(invoiceSale.totalAmount)}</span>
                  </div>
                </div>
              </div>

              {invoiceSale.note && (
                <div className="text-xs text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-200 dark:border-slate-800">
                  Примечание: {invoiceSale.note}
                </div>
              )}

              <div className="grid grid-cols-2 gap-8 pt-6 text-xs text-slate-500 dark:text-slate-400">
                <div className="border-t border-slate-300 dark:border-slate-700 pt-2">
                  Отпустил (кладовщик / менеджер): {invoiceSale.manager}
                </div>
                <div className="border-t border-slate-300 dark:border-slate-700 pt-2">
                  Получил (подпись, печать): ___________________
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
