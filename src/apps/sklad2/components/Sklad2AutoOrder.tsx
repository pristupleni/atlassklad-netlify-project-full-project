import { useMemo, useState } from 'react';
import { Copy, FileText, Send, ShoppingBag } from 'lucide-react';
import { CurrencyCode, ExchangeRates, Sklad2Counterparty, Sklad2Product } from '../types';
import { formatMoney } from '../utils/currency';
import { buildTelegramShareUrl, buildWhatsAppUrl, formatYmdSlash } from '../utils/qrAndSync';

interface Sklad2AutoOrderProps {
  currency: CurrencyCode;
  rates: ExchangeRates;
  products: Sklad2Product[];
  counterparties: Sklad2Counterparty[];
  onCreateOrderDocument: (supplierName: string, amountKgs: number, text: string) => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

export function Sklad2AutoOrder({
  currency,
  rates,
  products,
  counterparties,
  onCreateOrderDocument,
  onNotify,
}: Sklad2AutoOrderProps) {
  const sellers = useMemo(
    () => counterparties.filter((c) => c.role === 'seller' || c.role === 'both'),
    [counterparties]
  );

  const [selectedSupplierId, setSelectedSupplierId] = useState<string>(sellers[0]?.id || 'all');
  const [customQuantities, setCustomQuantities] = useState<Record<string, number>>({});
  const [checkedIds, setCheckedIds] = useState<Record<string, boolean>>({});

  const orderItems = useMemo(() => {
    return products
      .map((p) => {
        const recommendedQty = Math.max(
          0,
          Math.max(p.minStock * 2, Math.ceil(p.dailySalesRate * 14)) - p.quantity
        );
        const needsReorder = p.quantity <= p.minStock || recommendedQty > 0;
        const qty = customQuantities[p.id] ?? (recommendedQty > 0 ? recommendedQty : 5);
        return {
          product: p,
          needsReorder,
          qty,
          costKgs: qty * p.costPrice,
          checked: checkedIds[p.id] ?? p.quantity <= p.minStock,
        };
      })
      .filter((item) => {
        if (selectedSupplierId !== 'all' && item.product.supplierId !== selectedSupplierId) {
          return false;
        }
        return item.needsReorder || item.checked;
      });
  }, [products, customQuantities, checkedIds, selectedSupplierId]);

  const activeSupplier = useMemo(
    () => sellers.find((s) => s.id === selectedSupplierId),
    [sellers, selectedSupplierId]
  );

  const selectedLines = useMemo(
    () => orderItems.filter((i) => i.checked && i.qty > 0),
    [orderItems]
  );

  const totalOrderKgs = useMemo(
    () => selectedLines.reduce((s, i) => s + i.costKgs, 0),
    [selectedLines]
  );

  const orderMessageText = useMemo(() => {
    if (selectedLines.length === 0) return 'Выберите товары для формирования заявки автозакупа.';
    const lines = selectedLines.map(
      (i, idx) =>
        `${idx + 1}. ${i.product.name} [${i.product.sku}] — ${i.qty} ${i.product.unit} (ориентир ${formatMoney(i.costKgs, currency, rates)})`
    );
    return [
      `Заявка на автозакуп от ${formatYmdSlash(new Date())}`,
      activeSupplier ? `Поставщик: ${activeSupplier.name}` : 'Поставщик: Общая заявка',
      '',
      ...lines,
      '',
      `Итого ориентировочно: ${formatMoney(totalOrderKgs, currency, rates)}`,
    ].join('\n');
  }, [selectedLines, activeSupplier, totalOrderKgs, currency, rates]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(orderMessageText);
      onNotify('success', 'Текст заявки скопирован в буфер обмена');
    } catch {
      onNotify('error', 'Не удалось скопировать текст');
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Suggested Items */}
      <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ShoppingBag className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Рекомендации к автозакупу
            </h2>
          </div>

          <select
            value={selectedSupplierId}
            onChange={(e) => setSelectedSupplierId(e.target.value)}
            className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
          >
            <option value="all">Все поставщики</option>
            {sellers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {orderItems.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">
              По выбранному поставщику все остатки в норме.
            </div>
          ) : (
            orderItems.map((item) => {
              const p = item.product;
              const isCritical = p.quantity <= p.minStock;
              return (
                <div
                  key={p.id}
                  className="p-4 flex flex-wrap items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                >
                  <label className="flex items-start gap-3 cursor-pointer min-w-0 flex-1">
                    <input
                      type="checkbox"
                      checked={item.checked}
                      onChange={(e) =>
                        setCheckedIds((prev) => ({ ...prev, [p.id]: e.target.checked }))
                      }
                      className="mt-1 w-4 h-4 rounded border-slate-300 text-blue-600"
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {p.name}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-2">
                        <span className="font-mono">{p.sku}</span>
                        <span>·</span>
                        <span className={isCritical ? 'text-red-600 dark:text-red-400 font-medium' : ''}>
                          Остаток: {p.quantity} / мин. {p.minStock} {p.unit}
                        </span>
                        <span>·</span>
                        <span className="font-mono">Закуп до {p.recommendedReorderDate}</span>
                      </div>
                    </div>
                  </label>

                  <div className="flex items-center gap-3 shrink-0">
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min={1}
                        value={item.qty}
                        onChange={(e) =>
                          setCustomQuantities((prev) => ({
                            ...prev,
                            [p.id]: Math.max(1, Number(e.target.value) || 1),
                          }))
                        }
                        className="w-20 px-2.5 py-1.5 text-right font-mono text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                      />
                      <span className="text-xs text-slate-400">{p.unit}</span>
                    </div>
                    <div className="w-24 text-right font-mono text-xs font-semibold tabular-nums">
                      {formatMoney(item.costKgs, currency, rates)}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Right: Export / Messenger Dispatch */}
      <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Отправка заказа поставщику
          </h3>
          <span className="font-mono text-sm font-semibold text-blue-600 dark:text-blue-400 tabular-nums">
            {formatMoney(totalOrderKgs, currency, rates)}
          </span>
        </div>

        <textarea
          readOnly
          rows={9}
          value={orderMessageText}
          className="w-full p-3 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-800 dark:text-slate-200 leading-relaxed"
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <a
            href={buildTelegramShareUrl(orderMessageText, activeSupplier?.telegram)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium rounded-lg bg-[#229ED9] text-white hover:opacity-90 min-h-[44px]"
          >
            <Send className="w-4 h-4" />
            Перейти в Telegram
          </a>

          <a
            href={buildWhatsAppUrl(orderMessageText, activeSupplier?.whatsapp || activeSupplier?.phone)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium rounded-lg bg-[#16A34A] text-white hover:opacity-90 min-h-[44px]"
          >
            <Send className="w-4 h-4" />
            Перейти в WhatsApp
          </a>
        </div>

        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[40px]"
          >
            <Copy className="w-3.5 h-3.5" />
            Копировать
          </button>

          <button
            type="button"
            disabled={selectedLines.length === 0}
            onClick={() => {
              onCreateOrderDocument(
                activeSupplier?.name || 'Сборная заявка поставщикам',
                totalOrderKgs,
                orderMessageText
              );
              onNotify('success', 'Заявка сохранена во вкладку «Документы»');
            }}
            className="inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 min-h-[40px]"
          >
            <FileText className="w-3.5 h-3.5" />
            В Документы
          </button>
        </div>
      </div>
    </div>
  );
}
