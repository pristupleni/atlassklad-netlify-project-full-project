import { useMemo } from 'react';
import { Download, Flame, Snowflake } from 'lucide-react';
import { CurrencyCode, ExchangeRates, Sklad2Product, Sklad2Sale, Sklad2Section } from '../types';
import { convertFromKgs, formatMoney } from '../utils/currency';
import { downloadTextFile } from '../utils/qrAndSync';

interface Sklad2ReportsProps {
  currency: CurrencyCode;
  rates: ExchangeRates;
  products: Sklad2Product[];
  sales: Sklad2Sale[];
  onNavigate: (sec: Sklad2Section) => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

export function Sklad2Reports({
  currency,
  rates,
  products,
  sales,
  onNavigate,
  onNotify,
}: Sklad2ReportsProps) {
  const reportData = useMemo(() => {
    const map: Record<string, { qtySold: number; revenue: number; profit: number }> = {};

    for (const s of sales) {
      if (s.status !== 'completed') continue;
      for (const item of s.items) {
        if (!map[item.productId]) map[item.productId] = { qtySold: 0, revenue: 0, profit: 0 };
        const net = Math.round(item.qty * item.price * (1 - s.discountPct / 100));
        map[item.productId].qtySold += item.qty;
        map[item.productId].revenue += net;
        map[item.productId].profit += net - item.qty * item.costPrice;
      }
    }

    const rows = products
      .map((p) => {
        const stat = map[p.id] || { qtySold: 0, revenue: 0, profit: 0 };
        return {
          product: p,
          qtySold: stat.qtySold,
          revenue: stat.revenue,
          profit: stat.profit,
        };
      })
      .sort((a, b) => b.revenue - a.revenue);

    const totalRev = Math.max(
      1,
      rows.reduce((sum, r) => sum + r.revenue, 0)
    );

    let cumulative = 0;
    const abcRows = rows.map((r) => {
      cumulative += r.revenue;
      const share = (r.revenue / totalRev) * 100;
      const cumShare = (cumulative / totalRev) * 100;
      const group: 'A' | 'B' | 'C' =
        r.revenue === 0 ? 'C' : cumShare <= 80 ? 'A' : cumShare <= 95 ? 'B' : 'C';

      const velocity = Math.max(r.product.dailySalesRate, r.qtySold / 14);
      const daysLeft = velocity > 0 ? Math.round(r.product.quantity / velocity) : null;
      const recommendedOrder =
        r.product.quantity <= r.product.minStock
          ? Math.max(r.product.minStock * 2 - r.product.quantity, Math.ceil(velocity * 14))
          : 0;

      return {
        ...r,
        share,
        group,
        daysLeft,
        recommendedOrder,
      };
    });

    const maxRev = Math.max(1, abcRows[0]?.revenue || 1);
    const slowMovers = [...abcRows].sort((a, b) => a.qtySold - b.qtySold);

    const groupStats = {
      A: abcRows.filter((x) => x.group === 'A'),
      B: abcRows.filter((x) => x.group === 'B'),
      C: abcRows.filter((x) => x.group === 'C'),
    };

    return { abcRows, maxRev, slowMovers, groupStats };
  }, [products, sales]);

  const handleExportAbcCsv = () => {
    const headers = [
      'ABC',
      'SKU',
      'Наименование',
      'Продано',
      `Выручка (${currency})`,
      `Прибыль (${currency})`,
      'Доля %',
      'Остаток',
      'Хватит на (дн.)',
      'Дозаказ',
    ];
    const lines = reportData.abcRows.map((r) => [
      r.group,
      r.product.sku,
      r.product.name,
      r.qtySold,
      convertFromKgs(r.revenue, currency, rates).toFixed(2),
      convertFromKgs(r.profit, currency, rates).toFixed(2),
      r.share.toFixed(1),
      `${r.product.quantity} ${r.product.unit}`,
      r.daysLeft ?? '—',
      r.recommendedOrder,
    ]);
    const csv =
      '\uFEFF' +
      [headers.join(';'), ...lines.map((row) => row.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';'))].join(
        '\r\n'
      );
    downloadTextFile(`abc_otchet_${new Date().toISOString().slice(0, 10)}.csv`, csv, 'text/csv;charset=utf-8');
    onNotify('success', 'Отчет ABC-анализа выгружен в CSV');
  };

  return (
    <div className="space-y-6">
      {/* ABC Group KPI Cards */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5">
          <div className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
            Группа A · Локомотивы (до 80% выручки)
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
            {formatMoney(
              reportData.groupStats.A.reduce((s, i) => s + i.revenue, 0),
              currency,
              rates
            )}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {reportData.groupStats.A.length} позиций
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5">
          <div className="text-xs font-medium text-blue-600 dark:text-blue-400">
            Группа B · Стабильный спрос (15%)
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
            {formatMoney(
              reportData.groupStats.B.reduce((s, i) => s + i.revenue, 0),
              currency,
              rates
            )}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {reportData.groupStats.B.length} позиций
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Группа C · Редкий спрос / Застой (5%)
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
            {formatMoney(
              reportData.groupStats.C.reduce((s, i) => s + i.revenue, 0),
              currency,
              rates
            )}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {reportData.groupStats.C.length} позиций
          </div>
        </div>
      </section>

      {/* Active Leaders & Slow Movers */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-4 sm:px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2">
            <Flame className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Активно продаваемые товары (Лидеры)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Максимальная выручка и скорость оборота
              </p>
            </div>
          </div>

          <div className="p-4 sm:p-5 space-y-4">
            {reportData.abcRows.slice(0, 6).map((r, idx) => {
              const barPct = Math.round((r.revenue / reportData.maxRev) * 100);
              return (
                <div key={r.product.id} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-3 text-xs">
                    <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                      {idx + 1}. {r.product.name}
                    </span>
                    <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums shrink-0">
                      {formatMoney(r.revenue, currency, rates)}
                    </span>
                  </div>
                  <div className="h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-600 dark:bg-emerald-500 rounded-full"
                      style={{ width: `${Math.max(r.revenue > 0 ? 5 : 0, barPct)}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[11px] font-mono text-slate-400">
                    <span>
                      Продано: {r.qtySold} {r.product.unit}
                    </span>
                    <span>Прибыль: {formatMoney(r.profit, currency, rates)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-4 sm:px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2">
            <Snowflake className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Товары с низким спросом / Застой
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Кандидаты на акцию или пересмотр закупки
              </p>
            </div>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {reportData.slowMovers.slice(0, 6).map((r) => (
              <div
                key={r.product.id}
                className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-4 text-xs"
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                    {r.product.name}
                  </div>
                  <div className="text-slate-400 font-mono mt-0.5">
                    {r.product.sku} · На складе: {r.product.quantity} {r.product.unit}
                  </div>
                </div>
                <div className="text-right font-mono tabular-nums shrink-0">
                  <div
                    className={`font-semibold ${
                      r.qtySold === 0
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    Продаж: {r.qtySold} {r.product.unit}
                  </div>
                  <div className="text-slate-400">
                    Заморожено: {formatMoney(r.product.quantity * r.product.costPrice, currency, rates)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Full ABC & Days-Until-Stockout Table / Mobile Cards */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-4 sm:px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100">
              ABC-анализ и прогноз дней до обнуления
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Контроль запаса в днях и быстрый переход к автозакупу
            </p>
          </div>
          <button
            type="button"
            onClick={handleExportAbcCsv}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[40px]"
          >
            <Download className="w-3.5 h-3.5" />
            Выгрузить CSV
          </button>
        </div>

        {/* Mobile Cards (< md) */}
        <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
          {reportData.abcRows.map((row) => (
            <div key={row.product.id} className="p-4 space-y-2 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <span
                    className={`font-mono font-bold mr-2 ${
                      row.group === 'A'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : row.group === 'B'
                          ? 'text-blue-600 dark:text-blue-400'
                          : 'text-slate-400'
                    }`}
                  >
                    [{row.group}]
                  </span>
                  <span className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                    {row.product.name}
                  </span>
                </div>
                <span className="font-mono font-semibold tabular-nums shrink-0">
                  {formatMoney(row.revenue, currency, rates)}
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-slate-500 font-mono">
                <span>
                  Остаток: {row.product.quantity} {row.product.unit} · Хватит: ~{row.daysLeft ?? '—'} дн.
                </span>
                {row.recommendedOrder > 0 && (
                  <button
                    type="button"
                    onClick={() => onNavigate('auto_order')}
                    className="px-2.5 py-1.5 rounded-md bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800"
                  >
                    Дозаказ +{row.recommendedOrder}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Desktop Table (>= md) */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 text-[11px] font-semibold text-slate-500">
                <th className="py-3 px-4">ABC</th>
                <th className="py-3 px-4">Товар / SKU</th>
                <th className="py-3 px-4 text-right">Продано</th>
                <th className="py-3 px-4 text-right">Выручка (доля)</th>
                <th className="py-3 px-4 text-right">Прибыль</th>
                <th className="py-3 px-4 text-right">Хватит на</th>
                <th className="py-3 px-4 text-right">Дозаказ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {reportData.abcRows.map((row) => (
                <tr key={row.product.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="py-3 px-4 font-mono text-xs font-bold">
                    <span
                      className={
                        row.group === 'A'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : row.group === 'B'
                            ? 'text-blue-600 dark:text-blue-400'
                            : 'text-slate-400'
                      }
                    >
                      {row.group}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-medium text-slate-900 dark:text-slate-100">
                      {row.product.name}
                    </div>
                    <div className="font-mono text-xs text-slate-400">{row.product.sku}</div>
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-xs tabular-nums">
                    {row.qtySold} {row.product.unit}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                    <div className="font-medium">{formatMoney(row.revenue, currency, rates)}</div>
                    <div className="text-[11px] text-slate-400">{row.share.toFixed(1)}%</div>
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-xs text-emerald-700 dark:text-emerald-400 tabular-nums whitespace-nowrap">
                    {formatMoney(row.profit, currency, rates)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                    {row.daysLeft === null ? '—' : `~${row.daysLeft} дн.`}
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    {row.recommendedOrder > 0 ? (
                      <button
                        type="button"
                        onClick={() => onNavigate('auto_order')}
                        className="px-3 py-1.5 text-xs font-medium rounded-md bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800"
                      >
                        Автозакуп +{row.recommendedOrder}
                      </button>
                    ) : (
                      <span className="text-xs text-slate-400">В норме</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
