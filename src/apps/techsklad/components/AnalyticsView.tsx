import { useMemo, useRef } from 'react';
import { Download, RotateCcw, Upload } from 'lucide-react';
import { Product, SaleOrder, WarehouseState } from '../types/inventory';
import { downloadCsv, formatCurrency, formatNumber } from '../utils/formatters';

interface AnalyticsViewProps {
  state: WarehouseState;
  products: Product[];
  sales: SaleOrder[];
  onQuickRestock: (productId: string) => void;
  onImportJson: (jsonText: string) => { ok: boolean; error?: string };
  onResetDemo: () => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

export function AnalyticsView({
  state,
  products,
  sales,
  onQuickRestock,
  onImportJson,
  onResetDemo,
  onNotify,
}: AnalyticsViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const abcAnalysis = useMemo(() => {
    const revByProduct: Record<string, { revenue: number; qtySold: number; profit: number }> = {};

    for (const s of sales) {
      if (s.status === 'returned') continue;
      for (const item of s.items) {
        if (!revByProduct[item.productId]) {
          revByProduct[item.productId] = { revenue: 0, qtySold: 0, profit: 0 };
        }
        const netFactor = 1 - s.discountPercent / 100;
        const rev = item.qty * item.price * netFactor;
        const cost = item.qty * item.costPrice;
        revByProduct[item.productId].revenue += rev;
        revByProduct[item.productId].qtySold += item.qty;
        revByProduct[item.productId].profit += rev - cost;
      }
    }

    const rows = products
      .map((p) => {
        const stat = revByProduct[p.id] || { revenue: 0, qtySold: 0, profit: 0 };
        return {
          product: p,
          revenue: Math.round(stat.revenue),
          qtySold: stat.qtySold,
          profit: Math.round(stat.profit),
        };
      })
      .sort((a, b) => b.revenue - a.revenue);

    const totalRev = Math.max(
      1,
      rows.reduce((sum, r) => sum + r.revenue, 0)
    );

    let cumulative = 0;
    return rows.map((r) => {
      cumulative += r.revenue;
      const share = (r.revenue / totalRev) * 100;
      const cumShare = (cumulative / totalRev) * 100;
      const group: 'A' | 'B' | 'C' =
        r.revenue === 0 ? 'C' : cumShare <= 80 ? 'A' : cumShare <= 95 ? 'B' : 'C';

      // Daily velocity across ~14 day observation window
      const dailyVelocity = r.qtySold / 14;
      const daysLeft =
        dailyVelocity > 0 ? Math.round(r.product.quantity / dailyVelocity) : null;
      const recommendedOrder =
        r.product.quantity <= r.product.minStock
          ? Math.max(r.product.minStock * 2 - r.product.quantity, Math.ceil(dailyVelocity * 21))
          : 0;

      return {
        ...r,
        share,
        cumShare,
        group,
        dailyVelocity,
        daysLeft,
        recommendedOrder,
      };
    });
  }, [products, sales]);

  const groupCounts = useMemo(() => {
    const a = abcAnalysis.filter((x) => x.group === 'A');
    const b = abcAnalysis.filter((x) => x.group === 'B');
    const c = abcAnalysis.filter((x) => x.group === 'C');
    return {
      A: { count: a.length, revenue: a.reduce((s, i) => s + i.revenue, 0) },
      B: { count: b.length, revenue: b.reduce((s, i) => s + i.revenue, 0) },
      C: { count: c.length, revenue: c.reduce((s, i) => s + i.revenue, 0) },
    };
  }, [abcAnalysis]);

  const handleExportAbcCsv = () => {
    downloadCsv(
      `abc_analiz_${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Группа ABC',
        'SKU',
        'Наименование',
        'Продано ед.',
        'Выручка',
        'Прибыль',
        'Доля выручки %',
        'Остаток',
        'Прогноз дней до обнуления',
        'Рекомендуемый дозаказ',
      ],
      abcAnalysis.map((r) => [
        r.group,
        r.product.sku,
        r.product.name,
        r.qtySold,
        r.revenue,
        r.profit,
        formatNumber(r.share, 1),
        r.product.quantity,
        r.daysLeft === null ? '—' : r.daysLeft,
        r.recommendedOrder,
      ])
    );
    onNotify('success', 'Отчет ABC-анализа выгружен в CSV');
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `techsklad_backup_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onNotify('success', 'Резервная копия базы сохранена в JSON');
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      const res = onImportJson(text);
      if (res.ok) {
        onNotify('success', 'База данных успешно восстановлена из файла');
      } else {
        onNotify('error', res.error || 'Не удалось импортировать файл');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-6">
      {/* ABC Summary Cards */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
          <div className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
            Группа A · Локомотивы (до 80% выручки)
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
            {formatCurrency(groupCounts.A.revenue)}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {groupCounts.A.count} позиций в номенклатуре
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
          <div className="text-xs font-medium text-blue-600 dark:text-blue-400">
            Группа B · Стабильный спрос (15% выручки)
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
            {formatCurrency(groupCounts.B.revenue)}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {groupCounts.B.count} позиций в номенклатуре
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Группа C · Редкий спрос / Неликвиды (5%)
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
            {formatCurrency(groupCounts.C.revenue)}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {groupCounts.C.count} позиций в номенклатуре
          </div>
        </div>
      </section>

      {/* ABC & Forecast Table */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              ABC-анализ и прогноз дозаказа
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Расчет доли выручки, оборачиваемости и потребности в пополнении склада
            </p>
          </div>
          <button
            type="button"
            onClick={handleExportAbcCsv}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Выгрузить отчет CSV
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                <th className="py-3 px-4">ABC</th>
                <th className="py-3 px-4">Позиция / SKU</th>
                <th className="py-3 px-4 text-right">Продано</th>
                <th className="py-3 px-4 text-right">Выручка (доля)</th>
                <th className="py-3 px-4 text-right">Прибыль</th>
                <th className="py-3 px-4 text-right">Остаток</th>
                <th className="py-3 px-4 text-right">Хватит на</th>
                <th className="py-3 px-4 text-right">Закуп</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {abcAnalysis.map((row) => (
                <tr
                  key={row.product.id}
                  className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <td className="py-3 px-4 font-mono text-xs font-semibold">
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
                  <td className="py-3 px-4 max-w-[280px]">
                    <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                      {row.product.name}
                    </div>
                    <div className="font-mono text-xs text-slate-400">{row.product.sku}</div>
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-700 dark:text-slate-300">
                    {row.qtySold} {row.product.unit}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                    <div className="font-medium text-slate-900 dark:text-slate-100">
                      {formatCurrency(row.revenue)}
                    </div>
                    <div className="text-[11px] text-slate-400">{formatNumber(row.share, 1)}%</div>
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-emerald-700 dark:text-emerald-400">
                    {formatCurrency(row.profit)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-xs">
                    {row.product.quantity} {row.product.unit}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-600 dark:text-slate-300">
                    {row.daysLeft === null ? 'Нет расхода' : `~${row.daysLeft} дн.`}
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    {row.recommendedOrder > 0 ? (
                      <button
                        type="button"
                        onClick={() => onQuickRestock(row.product.id)}
                        className="px-3 py-1 text-xs font-medium rounded-md bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 hover:bg-amber-100 dark:hover:bg-amber-900/50"
                      >
                        Дозаказ +{row.recommendedOrder} {row.product.unit}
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

      {/* Backup & Data Management */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Резервное копирование и локальное хранилище
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Все изменения сохраняются автоматически в браузере. Вы можете выгрузить полную копию базы в JSON или загрузить сохраненный снимок.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Скачать JSON-бэкап
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            Восстановить из JSON
          </button>
          <button
            type="button"
            onClick={() => {
              onResetDemo();
              onNotify('success', 'Демонстрационная база восстановлена');
            }}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Сбросить демо-данные
          </button>
        </div>
      </section>
    </div>
  );
}
