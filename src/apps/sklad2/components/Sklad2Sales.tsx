import { useMemo, useState } from 'react';
import {
  FileText,
  Minus,
  Plus,
  Printer,
  RotateCcw,
  Search,
  ShoppingCart,
  Trash2,
  X,
} from 'lucide-react';
import {
  CurrencyCode,
  ExchangeRates,
  Sklad2Counterparty,
  Sklad2Product,
  Sklad2Sale,
} from '../types';
import { convertFromKgs, convertToKgs, formatMoney } from '../utils/currency';
import { formatDateTimeFull } from '../utils/qrAndSync';

interface Sklad2SalesProps {
  currency: CurrencyCode;
  rates: ExchangeRates;
  products: Sklad2Product[];
  counterparties: Sklad2Counterparty[];
  sales: Sklad2Sale[];
  canSell: boolean;
  onCreateSale: (input: {
    clientId: string;
    items: { productId: string; qty: number; price: number }[];
    discountPct: number;
    paymentType: Sklad2Sale['paymentType'];
  }) => { ok: boolean; error?: string; sale?: Sklad2Sale };
  onReturnSale: (saleId: string) => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

export function Sklad2Sales({
  currency,
  rates,
  products,
  counterparties,
  sales,
  canSell,
  onCreateSale,
  onReturnSale,
  onNotify,
}: Sklad2SalesProps) {
  const [tab, setTab] = useState<'pos' | 'list'>('pos');
  const [search, setSearch] = useState('');
  const [invoiceSale, setInvoiceSale] = useState<Sklad2Sale | null>(null);
  const buyers = useMemo(
    () => counterparties.filter((c) => c.role === 'buyer' || c.role === 'both'),
    [counterparties]
  );

  const [clientId, setClientId] = useState(buyers[0]?.id || '');
  const [paymentType, setPaymentType] = useState<Sklad2Sale['paymentType']>('cash');
  const [discountPct, setDiscountPct] = useState(0);
  const [cart, setCart] = useState<{ productId: string; qty: number; priceKgs: number }[]>([]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter(
      (p) =>
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.qrCode.toLowerCase().includes(q)
    );
  }, [products, search]);

  const addItem = (p: Sklad2Product) => {
    if (p.quantity <= 0) {
      onNotify('error', 'Товар закончился на складе');
      return;
    }
    setCart((prev) => {
      const ex = prev.find((i) => i.productId === p.id);
      if (ex) {
        if (ex.qty + 1 > p.quantity) {
          onNotify('error', `Максимум на складе: ${p.quantity} ${p.unit}`);
          return prev;
        }
        return prev.map((i) => (i.productId === p.id ? { ...i, qty: i.qty + 1 } : i));
      }
      return [...prev, { productId: p.id, qty: 1, priceKgs: p.sellPrice }];
    });
  };

  const totalKgs = useMemo(() => {
    const sub = cart.reduce((s, i) => s + i.qty * i.priceKgs, 0);
    return Math.round(sub * (1 - discountPct / 100));
  }, [cart, discountPct]);

  const handleCheckout = (e: React.FormEvent) => {
    e.preventDefault();
    const res = onCreateSale({
      clientId: clientId || buyers[0]?.id || '',
      items: cart.map((c) => ({ productId: c.productId, qty: c.qty, price: c.priceKgs })),
      discountPct,
      paymentType,
    });
    if (!res.ok) {
      onNotify('error', res.error || 'Ошибка продажи');
      return;
    }
    setCart([]);
    setDiscountPct(0);
    if (res.sale) setInvoiceSale(res.sale);
    onNotify(
      'success',
      `Продажа ${res.sale?.docNumber} проведена${paymentType === 'debt' ? ' и записана во вкладку Долгов' : ''}`
    );
  };

  const paymentLabel = (p: Sklad2Sale['paymentType']) =>
    p === 'debt' ? 'В долг' : p === 'card' ? 'Карта' : p === 'transfer' ? 'Перевод' : 'Наличные';

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg w-fit">
        <button
          type="button"
          onClick={() => setTab('pos')}
          className={`px-4 py-1.5 text-xs font-medium rounded-md min-h-[38px] ${
            tab === 'pos'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          Оформить продажу
        </button>
        <button
          type="button"
          onClick={() => setTab('list')}
          className={`px-4 py-1.5 text-xs font-medium rounded-md min-h-[38px] ${
            tab === 'list'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          История продаж ({sales.length})
        </button>
      </div>

      {tab === 'pos' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="p-4 border-b border-slate-100 dark:border-slate-800 relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-7 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Поиск по названию, SKU или QR-коду..."
                className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg min-h-[42px]"
              />
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[500px] overflow-y-auto">
              {filteredProducts.map((p) => (
                <div
                  key={p.id}
                  className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {p.name}
                    </div>
                    <div className="text-xs text-slate-400 font-mono">
                      {p.sku} · Остаток: {p.quantity} {p.unit}
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <span className="font-mono text-xs sm:text-sm font-semibold tabular-nums">
                      {formatMoney(p.sellPrice, currency, rates)}
                    </span>
                    <button
                      type="button"
                      disabled={!canSell || p.quantity <= 0}
                      onClick={() => addItem(p)}
                      className="px-3.5 py-2 text-xs font-medium rounded-lg bg-slate-900 dark:bg-blue-600 text-white disabled:opacity-40 min-h-[42px]"
                    >
                      В чек
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <form
            onSubmit={handleCheckout}
            className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-4"
          >
            <div className="flex items-center gap-2 text-sm font-semibold">
              <ShoppingCart className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              Чек реализации ({currency})
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="sm:col-span-2">
                <label className="block text-slate-500 mb-1">Покупатель</label>
                <select
                  value={clientId}
                  onChange={(e) => setClientId(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg min-h-[42px]"
                >
                  {buyers.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Оплата</label>
                <select
                  value={paymentType}
                  onChange={(e) => setPaymentType(e.target.value as Sklad2Sale['paymentType'])}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg min-h-[42px]"
                >
                  <option value="cash">Наличные</option>
                  <option value="card">Карта</option>
                  <option value="transfer">Перевод / р.с.</option>
                  <option value="debt">В долг (автозапись)</option>
                </select>
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Скидка %</label>
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={discountPct}
                  onChange={(e) => setDiscountPct(Math.max(0, Math.min(50, Number(e.target.value) || 0)))}
                  className="w-full px-3 py-2 font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg min-h-[42px]"
                />
              </div>
            </div>

            <div className="border border-slate-200 dark:border-slate-800 rounded-lg divide-y divide-slate-100 dark:divide-slate-800">
              {cart.length === 0 ? (
                <div className="p-5 text-center text-xs text-slate-400">Добавьте товары из списка</div>
              ) : (
                cart.map((line) => {
                  const prod = products.find((p) => p.id === line.productId);
                  if (!prod) return null;
                  const priceDisp = Number(convertFromKgs(line.priceKgs, currency, rates).toFixed(2));
                  return (
                    <div key={line.productId} className="p-3 space-y-2 text-xs">
                      <div className="flex justify-between gap-2">
                        <span className="font-medium truncate">{prod.name}</span>
                        <button
                          type="button"
                          onClick={() => setCart((p) => p.filter((x) => x.productId !== line.productId))}
                          className="text-slate-400 hover:text-red-600 p-1"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="inline-flex items-center border border-slate-200 dark:border-slate-700 rounded">
                          <button
                            type="button"
                            onClick={() =>
                              setCart((prev) =>
                                prev.map((x) =>
                                  x.productId === line.productId ? { ...x, qty: Math.max(1, x.qty - 1) } : x
                                )
                              )
                            }
                            className="p-2"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="px-2.5 font-mono">{line.qty}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setCart((prev) =>
                                prev.map((x) =>
                                  x.productId === line.productId
                                    ? { ...x, qty: Math.min(prod.quantity, x.qty + 1) }
                                    : x
                                )
                              )
                            }
                            className="p-2"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <input
                          type="number"
                          min={0}
                          step="any"
                          value={priceDisp}
                          onChange={(e) => {
                            const nextKgs = Math.round(
                              convertToKgs(Number(e.target.value) || 0, currency, rates)
                            );
                            setCart((prev) =>
                              prev.map((x) =>
                                x.productId === line.productId ? { ...x, priceKgs: nextKgs } : x
                              )
                            );
                          }}
                          className="w-28 px-2.5 py-1.5 text-right font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded min-h-[38px]"
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="flex items-baseline justify-between pt-2 border-t border-slate-200 dark:border-slate-800">
              <span className="text-sm font-semibold">Итого:</span>
              <span className="font-mono text-xl font-bold tabular-nums">
                {formatMoney(totalKgs, currency, rates)}
              </span>
            </div>

            <button
              type="submit"
              disabled={!canSell || cart.length === 0}
              className="w-full py-2.5 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-40 min-h-[46px]"
            >
              {canSell ? 'Провести продажу и открыть накладную' : 'Нет прав на оформление продаж'}
            </button>
          </form>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          {/* Mobile Sales Cards */}
          <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
            {sales.map((s) => (
              <div key={s.id} className="p-4 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                    {s.docNumber}
                  </span>
                  <span
                    className={`font-semibold ${
                      s.status === 'returned' ? 'text-red-600' : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    {s.status === 'returned' ? 'Возврат' : paymentLabel(s.paymentType)}
                  </span>
                </div>
                <div className="text-sm font-medium">{s.clientName}</div>
                <div className="flex items-center justify-between pt-1">
                  <span className="font-mono text-slate-400">{formatDateTimeFull(s.createdAt)}</span>
                  <span className="font-mono text-sm font-bold">
                    {formatMoney(s.totalAmount, currency, rates)}
                  </span>
                </div>
                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setInvoiceSale(s)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 min-h-[40px]"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    Накладная
                  </button>
                  {s.status !== 'returned' && canSell && (
                    <button
                      type="button"
                      onClick={() => {
                        onReturnSale(s.id);
                        onNotify('success', `Возврат по ${s.docNumber} проведен, остатки возвращены`);
                      }}
                      className="px-3 py-2 rounded-lg border border-red-200 dark:border-red-900 text-red-600 min-h-[40px]"
                    >
                      Возврат
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Desktop Sales Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 text-[11px] font-semibold text-slate-500">
                  <th className="py-3 px-4">Документ / Дата</th>
                  <th className="py-3 px-4">Покупатель</th>
                  <th className="py-3 px-4">Оплата / Статус</th>
                  <th className="py-3 px-4 text-right">Сумма</th>
                  <th className="py-3 px-4 text-right">Действия</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {sales.map((s) => (
                  <tr key={s.id}>
                    <td className="py-3 px-4">
                      <div className="font-mono font-medium">{s.docNumber}</div>
                      <div className="font-mono text-xs text-slate-400">
                        {formatDateTimeFull(s.createdAt)}
                      </div>
                    </td>
                    <td className="py-3 px-4">{s.clientName}</td>
                    <td className="py-3 px-4 text-xs">
                      <span className={s.status === 'returned' ? 'text-red-600 font-semibold' : ''}>
                        {s.status === 'returned' ? 'Возврат' : paymentLabel(s.paymentType)}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums">
                      {formatMoney(s.totalAmount, currency, rates)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setInvoiceSale(s)}
                          title="Печатная накладная"
                          className="p-1.5 rounded-md text-slate-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/40"
                        >
                          <FileText className="w-4 h-4" />
                        </button>
                        {s.status !== 'returned' && canSell && (
                          <button
                            type="button"
                            onClick={() => {
                              onReturnSale(s.id);
                              onNotify('success', `Возврат по ${s.docNumber} проведен, остатки возвращены`);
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
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Printable Delivery Note / Invoice Modal */}
      {invoiceSale && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-3xl w-full max-h-[92vh] overflow-y-auto shadow-2xl">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between no-print">
              <span className="text-sm font-semibold">Печатная накладная {invoiceSale.docNumber}</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Печать / PDF
                </button>
                <button type="button" onClick={() => setInvoiceSale(null)} className="p-1.5 text-slate-400">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-6 sm:p-8 space-y-6 printable-document">
              <div className="flex flex-wrap justify-between items-start gap-4 border-b border-slate-300 dark:border-slate-700 pb-4">
                <div>
                  <div className="text-lg font-bold">Товарная накладная № {invoiceSale.docNumber}</div>
                  <div className="text-xs text-slate-500 mt-1">
                    Дата: {formatDateTimeFull(invoiceSale.createdAt)} · Валюта: {currency}
                  </div>
                </div>
                <div className="text-right text-xs">
                  <div className="font-semibold">АтласСклад</div>
                  <div className="text-slate-500">Оплата: {paymentLabel(invoiceSale.paymentType)}</div>
                </div>
              </div>

              <div className="text-xs">
                <span className="text-slate-500">Покупатель: </span>
                <span className="font-semibold text-sm">{invoiceSale.clientName}</span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-y border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50">
                      <th className="py-2 px-2">№</th>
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
                        <td className="py-2 px-2">
                          <div>{item.name}</div>
                          <div className="font-mono text-[10px] text-slate-400">{item.sku}</div>
                        </td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums">
                          {item.qty} {item.unit}
                        </td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums">
                          {formatMoney(item.price, currency, rates)}
                        </td>
                        <td className="py-2 px-2 text-right font-mono font-semibold tabular-nums">
                          {formatMoney(item.qty * item.price, currency, rates)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-end text-sm font-bold border-t border-slate-300 dark:border-slate-700 pt-3">
                <span>Итого к оплате: {formatMoney(invoiceSale.totalAmount, currency, rates)}</span>
              </div>

              <div className="grid grid-cols-2 gap-6 pt-6 text-xs text-slate-500">
                <div className="border-t border-slate-300 dark:border-slate-700 pt-2">
                  Отпустил: ___________________
                </div>
                <div className="border-t border-slate-300 dark:border-slate-700 pt-2">
                  Получил: ___________________
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
