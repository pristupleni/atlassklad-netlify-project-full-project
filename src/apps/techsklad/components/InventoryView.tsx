import { useMemo, useState } from 'react';
import {
  Download,
  Edit3,
  Eye,
  PackagePlus,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  Counterparty,
  Product,
  StockMovement,
  UnitType,
  WarehouseZone,
} from '../types/inventory';
import {
  downloadCsv,
  formatCurrency,
  formatDateTime,
  formatNumber,
} from '../utils/formatters';
import { BarcodeSvg } from './BarcodeSvg';

interface InventoryViewProps {
  products: Product[];
  counterparties: Counterparty[];
  movements: StockMovement[];
  onUpsertProduct: (data: Omit<Product, 'id' | 'updatedAt'> & { id?: string }) => void;
  onDeleteProduct: (productId: string) => void;
  onQuickRestock: (productId: string) => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

const ZONES: WarehouseZone[] = [
  'Основной склад А',
  'Секция Б (Электротехника)',
  'Торговый зал',
  'Карантин / Брак',
];

const UNITS: UnitType[] = ['шт', 'м', 'кг', 'л', 'уп', 'компл'];

const CATEGORIES = [
  'Электроприводы',
  'Кабель и провод',
  'Автоматика',
  'Пневматика',
  'Измерительные приборы',
  'Крепеж и метизы',
  'Расходные материалы',
];

type StockFilter = 'all' | 'ok' | 'low' | 'out';
type SortField = 'name' | 'quantity' | 'value' | 'margin';

export function InventoryView({
  products,
  counterparties,
  movements,
  onUpsertProduct,
  onDeleteProduct,
  onQuickRestock,
  onNotify,
}: InventoryViewProps) {
  const [search, setSearch] = useState('');
  const [stockFilter, setStockFilter] = useState<StockFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [zoneFilter, setZoneFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<SortField>('name');

  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [editingProduct, setEditingProduct] = useState<Partial<Product> | null>(null);

  const suppliers = useMemo(
    () => counterparties.filter((c) => c.type === 'supplier' || c.type === 'both'),
    [counterparties]
  );

  const allCategories = useMemo(() => {
    const set = new Set([...CATEGORIES, ...products.map((p) => p.category)]);
    return Array.from(set);
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = products.filter((p) => {
      if (q) {
        const match =
          p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          p.barcode.toLowerCase().includes(q) ||
          p.binLocation.toLowerCase().includes(q) ||
          p.batchNumber.toLowerCase().includes(q);
        if (!match) return false;
      }
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
      if (zoneFilter !== 'all' && p.zone !== zoneFilter) return false;
      if (stockFilter === 'out' && p.quantity !== 0) return false;
      if (stockFilter === 'low' && (p.quantity === 0 || p.quantity > p.minStock)) return false;
      if (stockFilter === 'ok' && p.quantity <= p.minStock) return false;
      return true;
    });

    list.sort((a, b) => {
      if (sortBy === 'quantity') return b.quantity - a.quantity;
      if (sortBy === 'value') return b.quantity * b.costPrice - a.quantity * a.costPrice;
      if (sortBy === 'margin') {
        const mA = a.sellPrice > 0 ? (a.sellPrice - a.costPrice) / a.sellPrice : 0;
        const mB = b.sellPrice > 0 ? (b.sellPrice - b.costPrice) / b.sellPrice : 0;
        return mB - mA;
      }
      return a.name.localeCompare(b.name, 'ru');
    });
    return list;
  }, [products, search, categoryFilter, zoneFilter, stockFilter, sortBy]);

  const handleOpenCreate = () => {
    const rndBarcode = `46070${Math.floor(10000000 + Math.random() * 89999999)}`;
    setEditingProduct({
      sku: `SKU-${Math.floor(1000 + Math.random() * 9000)}`,
      barcode: rndBarcode,
      name: '',
      category: allCategories[0] || 'Автоматика',
      unit: 'шт',
      quantity: 0,
      reserved: 0,
      minStock: 5,
      costPrice: 1000,
      sellPrice: 1500,
      vatRate: 20,
      zone: 'Основной склад А',
      binLocation: 'А-01-01',
      batchNumber: `П-${new Date().getFullYear()}-01`,
      serialTracking: false,
      warrantyMonths: 12,
      supplierId: suppliers[0]?.id || '',
      specs: '',
    });
  };

  const handleSaveForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;
    if (!editingProduct.name?.trim() || !editingProduct.sku?.trim()) {
      onNotify('error', 'Заполните наименование и артикул (SKU)');
      return;
    }

    onUpsertProduct({
      id: editingProduct.id,
      sku: editingProduct.sku.trim(),
      barcode: (editingProduct.barcode || '4607000000000').trim(),
      name: editingProduct.name.trim(),
      category: editingProduct.category || 'Автоматика',
      unit: (editingProduct.unit as UnitType) || 'шт',
      quantity: Math.max(0, Number(editingProduct.quantity) || 0),
      reserved: Math.max(0, Number(editingProduct.reserved) || 0),
      minStock: Math.max(0, Number(editingProduct.minStock) || 0),
      costPrice: Math.max(0, Number(editingProduct.costPrice) || 0),
      sellPrice: Math.max(0, Number(editingProduct.sellPrice) || 0),
      vatRate: (Number(editingProduct.vatRate) as 0 | 10 | 20) ?? 20,
      zone: (editingProduct.zone as WarehouseZone) || 'Основной склад А',
      binLocation: (editingProduct.binLocation || 'А-01-01').trim(),
      batchNumber: (editingProduct.batchNumber || '—').trim(),
      serialTracking: Boolean(editingProduct.serialTracking),
      warrantyMonths: Math.max(0, Number(editingProduct.warrantyMonths) || 0),
      supplierId: editingProduct.supplierId || '',
      specs: (editingProduct.specs || '').trim(),
    });

    onNotify(
      'success',
      editingProduct.id ? 'Карточка ТМЦ обновлена' : 'Новая позиция добавлена в номенклатуру'
    );
    setEditingProduct(null);
  };

  const handleExportCsv = () => {
    downloadCsv(
      `sklad_ostatki_${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Артикул (SKU)',
        'Штрихкод',
        'Наименование',
        'Категория',
        'Ед. изм.',
        'Остаток',
        'Резерв',
        'Мин. порог',
        'Себестоимость',
        'Цена продажи',
        'Сумма на складе',
        'Зона хранения',
        'Ячейка',
        'Партия',
      ],
      filteredProducts.map((p) => [
        p.sku,
        p.barcode,
        p.name,
        p.category,
        p.unit,
        p.quantity,
        p.reserved,
        p.minStock,
        p.costPrice,
        p.sellPrice,
        p.quantity * p.costPrice,
        p.zone,
        p.binLocation,
        p.batchNumber,
      ])
    );
    onNotify('success', 'Файл остатков выгружен в CSV');
  };

  const selectedProductMovements = useMemo(() => {
    if (!selectedProduct) return [];
    return movements.filter((m) => m.productId === selectedProduct.id).slice(0, 10);
  }, [movements, selectedProduct]);

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Поиск по названию, SKU, штрихкоду, ячейке..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Экспорт CSV
            </button>
            <button
              type="button"
              onClick={handleOpenCreate}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Добавить товар
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          {/* Status segmented control */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            {(
              [
                ['all', `Все (${products.length})`],
                ['ok', 'В норме'],
                ['low', 'Ниже порога'],
                ['out', 'Нет в наличии'],
              ] as [StockFilter, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setStockFilter(key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  stockFilter === key
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-700 dark:text-slate-200"
              aria-label="Фильтр по категории"
            >
              <option value="all">Все категории</option>
              {allCategories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <select
              value={zoneFilter}
              onChange={(e) => setZoneFilter(e.target.value)}
              className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-700 dark:text-slate-200"
              aria-label="Фильтр по зоне"
            >
              <option value="all">Все зоны склада</option>
              {ZONES.map((z) => (
                <option key={z} value={z}>
                  {z}
                </option>
              ))}
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortField)}
              className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-700 dark:text-slate-200"
              aria-label="Сортировка"
            >
              <option value="name">Сорт: По названию</option>
              <option value="quantity">Сорт: По остатку</option>
              <option value="value">Сорт: По стоимости запаса</option>
              <option value="margin">Сорт: По маржинальности</option>
            </select>
          </div>
        </div>
      </div>

      {/* Data Grid */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        {filteredProducts.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              По заданным параметрам позиции не найдены.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setStockFilter('all');
                setCategoryFilter('all');
                setZoneFilter('all');
              }}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Сбросить фильтры
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4">Артикул / Позиция</th>
                  <th className="py-3 px-4">Размещение</th>
                  <th className="py-3 px-4">Состояние</th>
                  <th className="py-3 px-4 text-right">Остаток (резерв)</th>
                  <th className="py-3 px-4 text-right">Себест.</th>
                  <th className="py-3 px-4 text-right">Розница</th>
                  <th className="py-3 px-4 text-right">Маржа</th>
                  <th className="py-3 px-4 text-right">Оценка</th>
                  <th className="py-3 px-4 text-right">Действия</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {filteredProducts.map((p) => {
                  const marginPct =
                    p.sellPrice > 0 ? ((p.sellPrice - p.costPrice) / p.sellPrice) * 100 : 0;
                  const statusText =
                    p.quantity === 0
                      ? 'Нет в наличии'
                      : p.quantity <= p.minStock
                        ? 'Мало'
                        : 'В норме';
                  const statusClass =
                    p.quantity === 0
                      ? 'text-red-600 dark:text-red-400'
                      : p.quantity <= p.minStock
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-emerald-700 dark:text-emerald-400';

                  return (
                    <tr
                      key={p.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3 px-4 max-w-[300px]">
                        <button
                          type="button"
                          onClick={() => setSelectedProduct(p)}
                          className="text-left group block w-full"
                        >
                          <div className="font-medium text-slate-900 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 truncate">
                            {p.name}
                          </div>
                          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            <span className="font-mono">{p.sku}</span>
                            <span aria-hidden="true">·</span>
                            <span className="truncate">{p.category}</span>
                          </div>
                        </button>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300">
                        <div className="font-mono font-medium">{p.binLocation}</div>
                        <div className="text-slate-400 dark:text-slate-500 truncate max-w-[160px]">
                          {p.zone}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs font-medium whitespace-nowrap">
                        <span className={statusClass}>{statusText}</span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {formatNumber(p.quantity)} {p.unit}
                        </span>
                        {p.reserved > 0 && (
                          <span className="block text-[11px] text-amber-700 dark:text-amber-400">
                            резерв {p.reserved}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {formatCurrency(p.costPrice)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {formatCurrency(p.sellPrice)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                        {formatNumber(marginPct, 1)}%
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200 whitespace-nowrap">
                        {formatCurrency(p.quantity * p.costPrice)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onQuickRestock(p.id)}
                            title="Оформить приход"
                            className="p-1.5 rounded-md text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition-colors"
                          >
                            <PackagePlus className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelectedProduct(p)}
                            title="Техническая карточка"
                            className="p-1.5 rounded-md text-slate-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingProduct(p)}
                            title="Редактировать"
                            className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteProduct(p.id);
                              onNotify('success', `Позиция «${p.name}» удалена`);
                            }}
                            title="Удалить"
                            className="p-1.5 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Technical Card Modal */}
      {selectedProduct && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-mono">{selectedProduct.sku}</span>
                  <span aria-hidden="true">·</span>
                  <span>{selectedProduct.category}</span>
                </div>
                <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                  {selectedProduct.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedProduct(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-100 dark:border-slate-800">
                <BarcodeSvg code={selectedProduct.barcode} />
                <div className="grid grid-cols-3 gap-5 text-right">
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">На складе</div>
                    <div className="font-mono text-lg font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                      {selectedProduct.quantity} {selectedProduct.unit}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">Себестоимость</div>
                    <div className="font-mono text-lg font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
                      {formatCurrency(selectedProduct.costPrice)}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">Цена продажи</div>
                    <div className="font-mono text-lg font-semibold text-blue-600 dark:text-blue-400 tabular-nums">
                      {formatCurrency(selectedProduct.sellPrice)}
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs">
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block">Зона хранения</span>
                  <span className="font-medium text-slate-900 dark:text-slate-100 mt-0.5 block">
                    {selectedProduct.zone}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block">Складская ячейка</span>
                  <span className="font-mono font-medium text-slate-900 dark:text-slate-100 mt-0.5 block">
                    {selectedProduct.binLocation}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block">Номер партии</span>
                  <span className="font-mono font-medium text-slate-900 dark:text-slate-100 mt-0.5 block">
                    {selectedProduct.batchNumber}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block">Серийный учет</span>
                  <span className="font-medium text-slate-900 dark:text-slate-100 mt-0.5 block">
                    {selectedProduct.serialTracking ? 'Включен (S/N)' : 'Партийный'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block">Гарантия / НДС</span>
                  <span className="font-mono font-medium text-slate-900 dark:text-slate-100 mt-0.5 block">
                    {selectedProduct.warrantyMonths} мес. · НДС {selectedProduct.vatRate}%
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block">Поставщик</span>
                  <span className="font-medium text-slate-900 dark:text-slate-100 mt-0.5 block truncate">
                    {counterparties.find((c) => c.id === selectedProduct.supplierId)?.name || 'Не указан'}
                  </span>
                </div>
              </div>

              {selectedProduct.specs && (
                <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                    Технические параметры
                  </div>
                  <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                    {selectedProduct.specs}
                  </p>
                </div>
              )}

              <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
                  История движений по позиции
                </div>
                {selectedProductMovements.length === 0 ? (
                  <p className="text-xs text-slate-400">Операций по данной позиции пока не зафиксировано.</p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                    {selectedProductMovements.map((m) => (
                      <div key={m.id} className="py-2 flex items-center justify-between gap-3">
                        <div>
                          <span className="font-mono text-slate-700 dark:text-slate-300">
                            {m.docNumber}
                          </span>
                          <span className="mx-2 text-slate-400">·</span>
                          <span className="text-slate-600 dark:text-slate-300">{m.reason}</span>
                        </div>
                        <div className="flex items-center gap-3 shrink-0 font-mono tabular-nums">
                          <span className="text-slate-400">{formatDateTime(m.createdAt)}</span>
                          <span
                            className={`font-semibold ${
                              m.qtyDelta > 0
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-slate-800 dark:text-slate-200'
                            }`}
                          >
                            {m.qtyDelta > 0 ? `+${m.qtyDelta}` : m.qtyDelta} {m.unit}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2 bg-slate-50 dark:bg-slate-950/60">
              <button
                type="button"
                onClick={() => {
                  const prod = selectedProduct;
                  setSelectedProduct(null);
                  setEditingProduct(prod);
                }}
                className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800"
              >
                Редактировать
              </button>
              <button
                type="button"
                onClick={() => {
                  const id = selectedProduct.id;
                  setSelectedProduct(null);
                  onQuickRestock(id);
                }}
                className="px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700"
              >
                Оформить приход
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Modal */}
      {editingProduct && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[1px] flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveForm}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-xl"
          >
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {editingProduct.id ? 'Редактирование карточки ТМЦ' : 'Новая номенклатурная позиция'}
              </h3>
              <button
                type="button"
                onClick={() => setEditingProduct(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Наименование товара / оборудования *
                </label>
                <input
                  type="text"
                  required
                  value={editingProduct.name || ''}
                  onChange={(e) => setEditingProduct({ ...editingProduct, name: e.target.value })}
                  placeholder="Например: Датчик индуктивный M12 PNP"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Артикул (SKU) *
                </label>
                <input
                  type="text"
                  required
                  value={editingProduct.sku || ''}
                  onChange={(e) => setEditingProduct({ ...editingProduct, sku: e.target.value })}
                  className="w-full px-3 py-2 font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Штрихкод (EAN-13)
                </label>
                <input
                  type="text"
                  value={editingProduct.barcode || ''}
                  onChange={(e) => setEditingProduct({ ...editingProduct, barcode: e.target.value })}
                  className="w-full px-3 py-2 font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Категория
                </label>
                <select
                  value={editingProduct.category || ''}
                  onChange={(e) => setEditingProduct({ ...editingProduct, category: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                >
                  {allCategories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Ед. изм.
                  </label>
                  <select
                    value={editingProduct.unit || 'шт'}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, unit: e.target.value as UnitType })
                    }
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                  >
                    {UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    НДС (%)
                  </label>
                  <select
                    value={editingProduct.vatRate ?? 20}
                    onChange={(e) =>
                      setEditingProduct({
                        ...editingProduct,
                        vatRate: Number(e.target.value) as 0 | 10 | 20,
                      })
                    }
                    className="w-full px-3 py-2 font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                  >
                    <option value={20}>20%</option>
                    <option value={10}>10%</option>
                    <option value={0}>Без НДС</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Остаток
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={editingProduct.quantity ?? 0}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, quantity: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Мин. порог
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={editingProduct.minStock ?? 0}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, minStock: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Закупочная цена (₽)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={editingProduct.costPrice ?? 0}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, costPrice: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Цена продажи (₽)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={editingProduct.sellPrice ?? 0}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, sellPrice: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Зона склада
                </label>
                <select
                  value={editingProduct.zone || ZONES[0]}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, zone: e.target.value as WarehouseZone })
                  }
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                >
                  {ZONES.map((z) => (
                    <option key={z} value={z}>
                      {z}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Ячейка / стеллаж
                  </label>
                  <input
                    type="text"
                    value={editingProduct.binLocation || ''}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, binLocation: e.target.value })
                    }
                    className="w-full px-3 py-2 font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Партия
                  </label>
                  <input
                    type="text"
                    value={editingProduct.batchNumber || ''}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, batchNumber: e.target.value })
                    }
                    className="w-full px-3 py-2 font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Поставщик
                </label>
                <select
                  value={editingProduct.supplierId || ''}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, supplierId: e.target.value })
                  }
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                >
                  <option value="">Не указан</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-end gap-4 pb-1">
                <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(editingProduct.serialTracking)}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, serialTracking: e.target.checked })
                    }
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                  />
                  Серийный учет (S/N)
                </label>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Технические характеристики
                </label>
                <textarea
                  rows={2}
                  value={editingProduct.specs || ''}
                  onChange={(e) => setEditingProduct({ ...editingProduct, specs: e.target.value })}
                  placeholder="Напряжение, мощность, степень защиты IP, стандарты..."
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2 bg-slate-50 dark:bg-slate-950/60">
              <button
                type="button"
                onClick={() => setEditingProduct(null)}
                className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800"
              >
                Отмена
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700"
              >
                Сохранить позицию
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
