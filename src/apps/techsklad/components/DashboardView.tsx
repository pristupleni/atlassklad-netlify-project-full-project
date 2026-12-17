import { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  AlertTriangle,
  PackagePlus,
  ShoppingCart,
  TrendingUp,
} from 'lucide-react';
import { AppSection, Product, SaleOrder, StockMovement, WarehouseZone } from '../types/inventory';
import { formatCurrency, formatDateShort, formatDateTime, formatNumber } from '../utils/formatters';

interface DashboardViewProps {
  products: Product[];
  sales: SaleOrder[];
  movements: StockMovement[];
  onNavigate: (section: AppSection) => void;
  onQuickRestock: (productId: string) => void;
}

const ZONES: WarehouseZone[] = [
  'Основной склад А',
  'Секция Б (Электротехника)',
  'Торговый зал',
  'Карантин / Брак',
];

export function DashboardView({
  products,
  sales,
  movements,
  onNavigate,
  onQuickRestock,
}: DashboardViewProps) {
  const [periodDays, setPeriodDays] = useState<7 | 14 | 30>(14);
  const [hoveredDayIdx, setHoveredDayIdx] = useState<number | null>(null);

  const metrics = useMemo(() => {
    const activeSales = sales.filter((s) => s.status !== 'returned');
    const totalRevenue = activeSales.reduce((sum, s) => sum + s.totalAmount, 0);
    const totalCost = activeSales.reduce((sum, s) => sum + s.totalCost, 0);
    const grossProfit = totalRevenue - totalCost;
    const marginPercent = totalRevenue > 0 ? (grossProfit / totalRevenue) * 100 : 0;

    const inventoryCostValue = products.reduce((sum, p) => sum + p.quantity * p.costPrice, 0);
    const inventoryRetailValue = products.reduce((sum, p) => sum + p.quantity * p.sellPrice, 0);
    const totalUnits = products.reduce((sum, p) => sum + p.quantity, 0);

    const lowStockItems = products.filter((p) => p.quantity <= p.minStock);
    const outOfStockCount = products.filter((p) => p.quantity === 0).length;
    const pendingPayments = sales
      .filter((s) => s.status === 'pending_payment')
      .reduce((sum, s) => sum + s.totalAmount, 0);

    return {
      totalRevenue,
      grossProfit,
      marginPercent,
      inventoryCostValue,
      inventoryRetailValue,
      totalUnits,
      lowStockItems,
      outOfStockCount,
      pendingPayments,
      ordersCount: activeSales.length,
    };
  }, [products, sales]);

  const chartSeries = useMemo(() => {
    const baseDate = new Date('2026-12-16T12:00:00');
    const buckets: {
      dateKey: string;
      label: string;
      revenue: number;
      profit: number;
      orders: number;
    }[] = [];

    for (let i = periodDays - 1; i >= 0; i--) {
      const d = new Date(baseDate);
      d.setDate(d.getDate() - i);
      const dateKey = d.toISOString().slice(0, 10);
      buckets.push({
        dateKey,
        label: formatDateShort(d.toISOString()),
        revenue: 0,
        profit: 0,
        orders: 0,
      });
    }

    for (const sale of sales) {
      if (sale.status === 'returned') continue;
      const key = sale.createdAt.slice(0, 10);
      const bucket = buckets.find((b) => b.dateKey === key);
      if (bucket) {
        bucket.revenue += sale.totalAmount;
        bucket.profit += sale.totalAmount - sale.totalCost;
        bucket.orders += 1;
      }
    }

    const maxRevenue = Math.max(10000, ...buckets.map((b) => b.revenue));
    return { buckets, maxRevenue };
  }, [sales, periodDays]);

  const zoneBreakdown = useMemo(() => {
    const totalVal = Math.max(
      1,
      products.reduce((sum, p) => sum + p.quantity * p.costPrice, 0)
    );
    return ZONES.map((zone) => {
      const items = products.filter((p) => p.zone === zone);
      const value = items.reduce((sum, p) => sum + p.quantity * p.costPrice, 0);
      const share = Math.round((value / totalVal) * 100);
      return { zone, count: items.length, value, share };
    });
  }, [products]);

  const activeHover = hoveredDayIdx !== null ? chartSeries.buckets[hoveredDayIdx] : null;

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Общая выручка
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
            {formatCurrency(metrics.totalRevenue)}
          </div>
          <div className="mt-2 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>{metrics.ordersCount} отгрузок</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              Дебиторка: {formatCurrency(metrics.pendingPayments)}
            </span>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Валовая прибыль
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
            {formatCurrency(metrics.grossProfit)}
          </div>
          <div className="mt-2 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <TrendingUp className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span className="tabular-nums">
              Средняя маржа {formatNumber(metrics.marginPercent, 1)}%
            </span>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Капитал в остатках (себест.)
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
            {formatCurrency(metrics.inventoryCostValue)}
          </div>
          <div className="mt-2 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="tabular-nums">{products.length} SKU</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              Розн. оценка: {formatCurrency(metrics.inventoryRetailValue)}
            </span>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Контроль неснижаемого остатка
          </div>
          <div
            className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
              metrics.lowStockItems.length > 0
                ? 'text-amber-700 dark:text-amber-400'
                : 'text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {metrics.lowStockItems.length} поз.
          </div>
          <div className="mt-2 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>Нулевой остаток: {metrics.outOfStockCount}</span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => onNavigate('inventory')}
              className="text-blue-600 dark:text-blue-400 hover:underline font-medium"
            >
              К номенклатуре
            </button>
          </div>
        </div>
      </section>

      {/* Main Analytics & Zone Split */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Revenue & Margin SVG Chart */}
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Динамика реализации и прибыли
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {activeHover
                  ? `${activeHover.label} · Выручка: ${formatCurrency(activeHover.revenue)} · Прибыль: ${formatCurrency(activeHover.profit)} · Заказов: ${activeHover.orders}`
                  : 'Наведите на столбец для детализации по дню'}
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              {([7, 14, 30] as const).map((days) => (
                <button
                  key={days}
                  type="button"
                  onClick={() => setPeriodDays(days)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    periodDays === days
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {days} дн.
                </button>
              ))}
            </div>
          </div>

          <div className="mt-5 flex-1 min-h-[240px] flex flex-col justify-end">
            <svg
              viewBox="0 0 680 210"
              className="w-full h-56 overflow-visible"
              role="img"
              aria-label="График выручки и прибыли"
            >
              {/* Horizontal grid lines */}
              {[0, 0.25, 0.5, 0.75, 1].map((step, i) => {
                const y = 175 - step * 155;
                const val = Math.round(chartSeries.maxRevenue * step);
                return (
                  <g key={i}>
                    <line
                      x1={56}
                      y1={y}
                      x2={670}
                      y2={y}
                      className="stroke-slate-100 dark:stroke-slate-800"
                      strokeWidth={1}
                    />
                    <text
                      x={48}
                      y={y + 4}
                      textAnchor="end"
                      className="fill-slate-400 dark:fill-slate-500 font-mono text-[10px]"
                    >
                      {val >= 1000 ? `${Math.round(val / 1000)}к` : val}
                    </text>
                  </g>
                );
              })}

              {/* Bars */}
              {chartSeries.buckets.map((bucket, idx) => {
                const plotWidth = 604;
                const slotW = plotWidth / chartSeries.buckets.length;
                const barW = Math.max(6, Math.min(26, slotW * 0.62));
                const x = 62 + idx * slotW + (slotW - barW) / 2;
                const revH = Math.max(2, (bucket.revenue / chartSeries.maxRevenue) * 155);
                const profH = Math.max(
                  bucket.profit > 0 ? 2 : 0,
                  (bucket.profit / chartSeries.maxRevenue) * 155
                );
                const isHovered = hoveredDayIdx === idx;
                const showLabel =
                  periodDays <= 14 || idx % 4 === 0 || idx === chartSeries.buckets.length - 1;

                return (
                  <g
                    key={bucket.dateKey}
                    onMouseEnter={() => setHoveredDayIdx(idx)}
                    onMouseLeave={() => setHoveredDayIdx(null)}
                    className="cursor-pointer"
                  >
                    <rect
                      x={62 + idx * slotW}
                      y={16}
                      width={slotW}
                      height={165}
                      fill="transparent"
                    />
                    {/* Revenue bar */}
                    <rect
                      x={x}
                      y={175 - revH}
                      width={barW}
                      height={revH}
                      rx={2}
                      className={`transition-opacity duration-150 ${
                        isHovered
                          ? 'fill-blue-600 dark:fill-blue-500'
                          : bucket.revenue > 0
                            ? 'fill-blue-500/80 dark:fill-blue-500/70'
                            : 'fill-slate-200 dark:fill-slate-800'
                      }`}
                    />
                    {/* Profit overlay bar */}
                    {profH > 0 && (
                      <rect
                        x={x}
                        y={175 - profH}
                        width={barW}
                        height={profH}
                        rx={2}
                        className="fill-emerald-600 dark:fill-emerald-400"
                      />
                    )}
                    {showLabel && (
                      <text
                        x={x + barW / 2}
                        y={196}
                        textAnchor="middle"
                        className="fill-slate-500 dark:fill-slate-400 font-mono text-[10px]"
                      >
                        {bucket.label.replace('.', '')}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>

            <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-600 dark:text-slate-400">
              <div className="flex items-center gap-5">
                <span className="inline-flex items-center gap-2">
                  <span className="w-3 h-3 rounded-xs bg-blue-500 inline-block" />
                  Выручка
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="w-3 h-3 rounded-xs bg-emerald-600 dark:bg-emerald-400 inline-block" />
                  Валовая прибыль
                </span>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('analytics')}
                className="inline-flex items-center gap-1.5 text-blue-600 dark:text-blue-400 hover:underline font-medium"
              >
                Открыть ABC-анализ и прогнозы
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Warehouse Zones Distribution */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Загрузка зон хранения
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Распределение стоимости ТМЦ по секциям
            </p>

            <div className="mt-5 space-y-4">
              {zoneBreakdown.map((item) => (
                <div key={item.zone} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-800 dark:text-slate-200 truncate pr-2">
                      {item.zone}
                    </span>
                    <span className="font-mono text-slate-600 dark:text-slate-400 tabular-nums shrink-0">
                      {formatCurrency(item.value)} ({item.share}%)
                    </span>
                  </div>
                  <div className="h-2 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-blue-600 dark:bg-blue-500 rounded-full transition-all duration-300"
                      style={{ width: `${Math.max(item.value > 0 ? 4 : 0, item.share)}%` }}
                    />
                  </div>
                  <div className="text-[11px] text-slate-400 dark:text-slate-500">
                    {item.count} поз. номенклатуры
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('sales')}
              className="flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors whitespace-nowrap"
            >
              <ShoppingCart className="w-3.5 h-3.5" />
              Новая продажа
            </button>
            <button
              type="button"
              onClick={() => onNavigate('movements')}
              className="flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <PackagePlus className="w-3.5 h-3.5" />
              Операции
            </button>
          </div>
        </div>
      </section>

      {/* Bottom Split: Low Stock + Recent Operations */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Critical Stock Alerts */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Позиции требующие пополнения
              </h2>
            </div>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              {metrics.lowStockItems.length} поз.
            </span>
          </div>

          {metrics.lowStockItems.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              Все складские позиции выше минимального порога.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {metrics.lowStockItems.slice(0, 6).map((item) => {
                const deficit = Math.max(0, item.minStock - item.quantity);
                return (
                  <div
                    key={item.id}
                    className="px-5 py-3 flex items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {item.name}
                      </div>
                      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        <span className="font-mono">{item.sku}</span>
                        <span aria-hidden="true">·</span>
                        <span>Ячейка {item.binLocation}</span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={`font-medium ${
                            item.quantity === 0
                              ? 'text-red-600 dark:text-red-400'
                              : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {item.quantity === 0 ? 'Нет на складе' : `Дефицит ${deficit} ${item.unit}`}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right font-mono text-xs tabular-nums">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                          {item.quantity} / {item.minStock} {item.unit}
                        </div>
                        <div className="text-slate-400">факт / мин.</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onQuickRestock(item.id)}
                        className="px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                      >
                        Принять
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Recent Warehouse Movements */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Последние складские операции
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('movements')}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
            >
              Весь журнал
            </button>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {movements.slice(0, 6).map((m) => {
              const isIn = m.type === 'receipt' || (m.type === 'inventory_adjust' && m.qtyDelta > 0);
              const isTransfer = m.type === 'transfer';
              const typeLabel =
                m.type === 'receipt'
                  ? 'Приход'
                  : m.type === 'shipment'
                    ? 'Отгрузка'
                    : m.type === 'writeoff'
                      ? 'Списание'
                      : m.type === 'transfer'
                        ? 'Перемещение'
                        : 'Инвентаризация';

              return (
                <div
                  key={m.id}
                  className="px-5 py-3 flex items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`mt-0.5 p-1.5 rounded-md border ${
                        isTransfer
                          ? 'border-blue-200 dark:border-blue-800 text-blue-600 dark:text-blue-400 bg-blue-50/50 dark:bg-blue-950/40'
                          : isIn
                            ? 'border-emerald-200 dark:border-emerald-800 text-emerald-600 dark:text-emerald-400 bg-emerald-50/50 dark:bg-emerald-950/40'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-800'
                      }`}
                    >
                      {isIn ? (
                        <ArrowDownLeft className="w-3.5 h-3.5" />
                      ) : (
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {m.productName}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        <span className="font-mono">{m.docNumber}</span>
                        <span aria-hidden="true">·</span>
                        <span>{typeLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatDateTime(m.createdAt)}</span>
                      </div>
                    </div>
                  </div>

                  <div
                    className={`font-mono text-sm font-semibold tabular-nums shrink-0 ${
                      isTransfer
                        ? 'text-blue-600 dark:text-blue-400'
                        : m.qtyDelta > 0
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {isTransfer
                      ? `${m.qtyDelta} ${m.unit}`
                      : `${m.qtyDelta > 0 ? '+' : ''}${m.qtyDelta} ${m.unit}`}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
