import { useMemo, useState } from 'react';
import { ArrowRight, Plus, Receipt, TrendingUp, Wallet } from 'lucide-react';
import {
  CurrencyCode,
  DebtRecord,
  ExchangeRates,
  ExpenseRecord,
  FinancialGoal,
  Sklad2Product,
  Sklad2Sale,
  Sklad2Section,
} from '../types';
import { convertFromKgs, convertToKgs, formatMoney } from '../utils/currency';

interface Sklad2OverviewProps {
  currency: CurrencyCode;
  rates: ExchangeRates;
  products: Sklad2Product[];
  sales: Sklad2Sale[];
  expenses: ExpenseRecord[];
  debts: DebtRecord[];
  goals: FinancialGoal[];
  onAddExpense: (exp: Omit<ExpenseRecord, 'id'>) => void;
  onNavigate: (sec: Sklad2Section) => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

export function Sklad2Overview({
  currency,
  rates,
  products,
  sales,
  expenses,
  debts,
  goals,
  onAddExpense,
  onNavigate,
  onNotify,
}: Sklad2OverviewProps) {
  const [selectedMonth, setSelectedMonth] = useState('2026-12');
  const [periodDays, setPeriodDays] = useState<7 | 14 | 30>(14);
  const [hoveredDayIdx, setHoveredDayIdx] = useState<number | null>(null);
  const [expTitle, setExpTitle] = useState('');
  const [expCategory, setExpCategory] = useState<ExpenseRecord['category']>('Логистика');
  const [expAmountDisplay, setExpAmountDisplay] = useState('');
  const [expDate, setExpDate] = useState('2026-12-16');

  const monthSummary = useMemo(() => {
    const monthSales = sales.filter(
      (s) => s.status === 'completed' && s.createdAt.slice(0, 7) === selectedMonth
    );
    const monthExpenses = expenses.filter((e) => e.date.slice(0, 7) === selectedMonth);

    const turnover = monthSales.reduce((s, x) => s + x.totalAmount, 0);
    const cogs = monthSales.reduce((s, x) => s + x.totalCost, 0);
    const opExpenses = monthExpenses.reduce((s, x) => s + x.amount, 0);
    const grossProfit = turnover - cogs;
    const netProfit = grossProfit - opExpenses;
    const marginPct = turnover > 0 ? ((grossProfit / turnover) * 100).toFixed(1) : '0.0';

    const owedToMe = debts
      .filter((d) => d.direction === 'owed_to_me' && d.status !== 'settled')
      .reduce((s, d) => s + Math.max(0, d.amount - d.paidAmount), 0);
    const iOwe = debts
      .filter((d) => d.direction === 'i_owe' && d.status !== 'settled')
      .reduce((s, d) => s + Math.max(0, d.amount - d.paidAmount), 0);

    const lowStockCount = products.filter((p) => p.quantity <= p.minStock).length;
    const stockValue = products.reduce((s, p) => s + p.quantity * p.costPrice, 0);
    const retailValue = products.reduce((s, p) => s + p.quantity * p.sellPrice, 0);

    return {
      turnover,
      cogs,
      opExpenses,
      grossProfit,
      netProfit,
      marginPct,
      ordersCount: monthSales.length,
      monthExpenses,
      owedToMe,
      iOwe,
      lowStockCount,
      stockValue,
      retailValue,
    };
  }, [sales, expenses, debts, products, selectedMonth]);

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
      const dd = String(d.getDate()).padStart(2, '0');
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      buckets.push({
        dateKey,
        label: `${dd}.${mm}`,
        revenue: 0,
        profit: 0,
        orders: 0,
      });
    }

    for (const sale of sales) {
      if (sale.status !== 'completed') continue;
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
    const map = new Map<string, { count: number; value: number }>();
    let totalVal = 0;
    for (const p of products) {
      const val = p.quantity * p.costPrice;
      totalVal += val;
      const cur = map.get(p.zone) || { count: 0, value: 0 };
      map.set(p.zone, { count: cur.count + 1, value: cur.value + val });
    }
    const denom = Math.max(1, totalVal);
    return Array.from(map.entries())
      .map(([zone, info]) => ({
        zone,
        count: info.count,
        value: info.value,
        share: Math.round((info.value / denom) * 100),
      }))
      .sort((a, b) => b.value - a.value);
  }, [products]);

  const activeHover = hoveredDayIdx !== null ? chartSeries.buckets[hoveredDayIdx] : null;

  const handleAddExpense = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(expAmountDisplay);
    if (!expTitle.trim() || !num || num <= 0) {
      onNotify('error', 'Укажите название и сумму расхода');
      return;
    }
    const kgsAmount = Math.round(convertToKgs(num, currency, rates));
    onAddExpense({
      title: expTitle.trim(),
      category: expCategory,
      amount: kgsAmount,
      date: expDate,
      note: '',
    });
    setExpTitle('');
    setExpAmountDisplay('');
    onNotify('success', 'Расход добавлен в месячный отчет');
  };

  return (
    <div className="space-y-5">
      {/* Month selector bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 sm:px-5 py-3.5">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Итоги за месяц: обороты, траты и чистая выручка
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Автопересчет в {currency} · Маржа: {monthSummary.marginPct}%
          </p>
        </div>
        <input
          type="month"
          value={selectedMonth}
          onChange={(e) => setSelectedMonth(e.target.value)}
          className="px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 min-h-[42px]"
        />
      </div>

      {/* 4 KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Оборот за месяц
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
            {formatMoney(monthSummary.turnover, currency, rates)}
          </div>
          <div className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            {monthSummary.ordersCount} продаж · Розн. склад:{' '}
            {formatMoney(monthSummary.retailValue, currency, rates)}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Траты (себест. + опер. расходы)
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
            {formatMoney(monthSummary.cogs + monthSummary.opExpenses, currency, rates)}
          </div>
          <div className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            Опер. расходы: {formatMoney(monthSummary.opExpenses, currency, rates)}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Чистая прибыль за месяц
          </div>
          <div
            className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
              monthSummary.netProfit >= 0
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-red-600 dark:text-red-400'
            }`}
          >
            {formatMoney(monthSummary.netProfit, currency, rates)}
          </div>
          <div className="mt-2 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <TrendingUp className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>Валовая прибыль: {formatMoney(monthSummary.grossProfit, currency, rates)}</span>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Баланс долгов (Дебит / Кредит)
          </div>
          <div className="mt-2 font-mono text-lg font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
            +{formatMoney(monthSummary.owedToMe, currency, rates)}
          </div>
          <div className="mt-1 flex items-center justify-between text-xs">
            <span className="text-red-600 dark:text-red-400 font-mono tabular-nums">
              Я должен: -{formatMoney(monthSummary.iOwe, currency, rates)}
            </span>
            <button
              type="button"
              onClick={() => onNavigate('debts')}
              className="text-blue-600 dark:text-blue-400 hover:underline font-medium min-h-[32px]"
            >
              Долги
            </button>
          </div>
        </div>
      </section>

      {/* Revenue & Profit Analytics Chart + Warehouse Zone Load */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h3 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100">
                Динамика выручки, оборота и прибыли
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {activeHover
                  ? `${activeHover.label} · Выручка: ${formatMoney(activeHover.revenue, currency, rates)} · Прибыль: ${formatMoney(activeHover.profit, currency, rates)} (${activeHover.orders} чек.)`
                  : 'Нажмите или наведите на столбец для детализации по дню'}
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              {([7, 14, 30] as const).map((days) => (
                <button
                  key={days}
                  type="button"
                  onClick={() => {
                    setPeriodDays(days);
                    setHoveredDayIdx(null);
                  }}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap min-h-[36px] ${
                    periodDays === days
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {days} дн.
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 flex-1 min-h-[210px] flex flex-col justify-end overflow-hidden">
            <svg
              viewBox="0 0 680 210"
              className="w-full h-52 sm:h-56 overflow-visible"
              role="img"
              aria-label="График выручки и прибыли"
            >
              {[0, 0.25, 0.5, 0.75, 1].map((step, i) => {
                const y = 175 - step * 155;
                const valDisp = Math.round(
                  convertFromKgs(chartSeries.maxRevenue * step, currency, rates)
                );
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
                      {valDisp >= 1000 ? `${Math.round(valDisp / 1000)}к` : valDisp}
                    </text>
                  </g>
                );
              })}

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
                  periodDays <= 14 ? idx % 2 === 0 || periodDays === 7 : idx % 5 === 0 || idx === chartSeries.buckets.length - 1;

                return (
                  <g
                    key={bucket.dateKey}
                    onMouseEnter={() => setHoveredDayIdx(idx)}
                    onClick={() => setHoveredDayIdx(idx)}
                    className="cursor-pointer"
                  >
                    <rect x={62 + idx * slotW} y={16} width={slotW} height={165} fill="transparent" />
                    <rect
                      x={x}
                      y={175 - revH}
                      width={barW}
                      height={revH}
                      rx={2}
                      className={
                        isHovered
                          ? 'fill-blue-600 dark:fill-blue-500'
                          : bucket.revenue > 0
                            ? 'fill-blue-500/80 dark:fill-blue-500/70'
                            : 'fill-slate-200 dark:fill-slate-800'
                      }
                    />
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
                        {bucket.label}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>

            <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-400">
              <div className="flex items-center gap-4">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-xs bg-blue-500 inline-block" />
                  Выручка
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-xs bg-emerald-600 dark:bg-emerald-400 inline-block" />
                  Прибыль
                </span>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('reports')}
                className="inline-flex items-center gap-1.5 text-blue-600 dark:text-blue-400 hover:underline font-medium min-h-[36px]"
              >
                Открыть ABC-анализ и прогнозы
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Warehouse Zones Distribution */}
        <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-4">
          <div>
            <h3 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100">
              Загрузка зон склада
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Стоимость остатков по секциям ({formatMoney(monthSummary.stockValue, currency, rates)})
            </p>

            <div className="mt-4 space-y-3.5">
              {zoneBreakdown.map((item) => (
                <div key={item.zone} className="space-y-1">
                  <div className="flex items-center justify-between text-xs gap-2">
                    <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                      {item.zone}
                    </span>
                    <span className="font-mono text-slate-600 dark:text-slate-400 tabular-nums shrink-0">
                      {formatMoney(item.value, currency, rates)} ({item.share}%)
                    </span>
                  </div>
                  <div className="h-2 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-blue-600 dark:bg-blue-500 rounded-full"
                      style={{ width: `${Math.max(item.value > 0 ? 4 : 0, item.share)}%` }}
                    />
                  </div>
                  <div className="text-[11px] text-slate-400">{item.count} поз. номенклатуры</div>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onNavigate('auto_order')}
              className="px-3 py-2.5 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 min-h-[44px]"
            >
              Автозакуп ({monthSummary.lowStockCount})
            </button>
            <button
              type="button"
              onClick={() => onNavigate('added_db')}
              className="px-3 py-2.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[44px]"
            >
              База QR
            </button>
          </div>
        </div>
      </section>

      {/* Expenses Ledger + Goals Snapshot */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-4 sm:px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Receipt className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Операционные траты за {selectedMonth}
              </h3>
            </div>
            <span className="font-mono text-xs font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
              {formatMoney(monthSummary.opExpenses, currency, rates)}
            </span>
          </div>

          <form
            onSubmit={handleAddExpense}
            className="p-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 grid grid-cols-1 sm:grid-cols-12 gap-2.5"
          >
            <input
              type="text"
              value={expTitle}
              onChange={(e) => setExpTitle(e.target.value)}
              placeholder="Статья расхода (напр., Доставка)"
              className="sm:col-span-4 px-3 py-2.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg min-h-[42px]"
            />
            <select
              value={expCategory}
              onChange={(e) => setExpCategory(e.target.value as ExpenseRecord['category'])}
              className="sm:col-span-3 px-2.5 py-2.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg min-h-[42px]"
            >
              <option value="Логистика">Логистика</option>
              <option value="Аренда">Аренда</option>
              <option value="Зарплата">Зарплата</option>
              <option value="Закупка">Закупка</option>
              <option value="Налоги и связь">Налоги и связь</option>
              <option value="Прочее">Прочее</option>
            </select>
            <input
              type="number"
              min={1}
              step="any"
              value={expAmountDisplay}
              onChange={(e) => setExpAmountDisplay(e.target.value)}
              placeholder={`Сумма (${currency})`}
              className="sm:col-span-2 px-2.5 py-2.5 text-xs font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg min-h-[42px]"
            />
            <input
              type="date"
              value={expDate}
              onChange={(e) => setExpDate(e.target.value)}
              className="sm:col-span-2 px-2 py-2.5 text-xs font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg min-h-[42px]"
            />
            <button
              type="submit"
              className="sm:col-span-1 flex items-center justify-center p-2 rounded-lg bg-blue-600 text-white hover:bg-blue-700 min-h-[42px]"
              title="Добавить расход"
            >
              <Plus className="w-4 h-4" />
            </button>
          </form>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {monthSummary.monthExpenses.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">
                За выбранный месяц траты не записаны.
              </div>
            ) : (
              monthSummary.monthExpenses.map((exp) => (
                <div key={exp.id} className="px-4 sm:px-5 py-3 flex items-center justify-between gap-4 text-xs">
                  <div>
                    <div className="font-medium text-slate-900 dark:text-slate-100">{exp.title}</div>
                    <div className="text-slate-400 mt-0.5">
                      {exp.category} · <span className="font-mono">{exp.date}</span>
                    </div>
                  </div>
                  <div className="font-mono font-semibold text-slate-800 dark:text-slate-200 tabular-nums shrink-0">
                    -{formatMoney(exp.amount, currency, rates)}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Wallet className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Цели и копилки
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('goals')}
                className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline min-h-[32px]"
              >
                Все копилки
              </button>
            </div>

            <div className="space-y-4">
              {goals.slice(0, 3).map((g) => {
                const pct = Math.min(100, Math.round((g.currentAmount / Math.max(1, g.targetAmount)) * 100));
                return (
                  <div key={g.id} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-800 dark:text-slate-200 truncate pr-2">
                        {g.title}
                      </span>
                      <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                        {pct}%
                      </span>
                    </div>
                    <div className="h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-blue-600 dark:bg-blue-500 rounded-full"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="flex justify-between text-[11px] font-mono text-slate-400 tabular-nums">
                      <span>{formatMoney(g.currentAmount, currency, rates)}</span>
                      <span>Цель: {formatMoney(g.targetAmount, currency, rates)}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
