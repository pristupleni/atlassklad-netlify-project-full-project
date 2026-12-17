import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  ClipboardCheck,
  Download,
  PackageMinus,
  PackagePlus,
  Search,
} from 'lucide-react';
import { RecordMovementInput } from '../store/useWarehouseStore';
import {
  Counterparty,
  InventoryAuditRecord,
  MovementType,
  Product,
  StockMovement,
  WarehouseZone,
} from '../types/inventory';
import { downloadCsv, formatCurrency, formatDateTime, formatNumber } from '../utils/formatters';

interface MovementsViewProps {
  products: Product[];
  counterparties: Counterparty[];
  movements: StockMovement[];
  audits: InventoryAuditRecord[];
  preselectedProductId?: string | null;
  onClearPreselect: () => void;
  onRecordMovement: (input: RecordMovementInput) => { ok: boolean; error?: string };
  onApplyAudit: (
    zone: WarehouseZone | 'Все зоны',
    responsible: string,
    counts: Record<string, number>
  ) => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

const ZONES: WarehouseZone[] = [
  'Основной склад А',
  'Секция Б (Электротехника)',
  'Торговый зал',
  'Карантин / Брак',
];

const TYPE_LABELS: Record<MovementType, string> = {
  receipt: 'Приход (Приёмка)',
  shipment: 'Расход (Продажа)',
  writeoff: 'Акт списания',
  transfer: 'Перемещение',
  inventory_adjust: 'Инвентаризация',
};

export function MovementsView({
  products,
  counterparties,
  movements,
  audits,
  preselectedProductId,
  onClearPreselect,
  onRecordMovement,
  onApplyAudit,
  onNotify,
}: MovementsViewProps) {
  const [activeTab, setActiveTab] = useState<'journal' | 'operation' | 'audit'>(
    preselectedProductId ? 'operation' : 'journal'
  );

  // Journal state
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | MovementType>('all');

  // Operation form state
  const [opType, setOpType] = useState<'receipt' | 'writeoff' | 'transfer'>('receipt');
  const [productId, setProductId] = useState<string>(
    preselectedProductId || products[0]?.id || ''
  );
  const [qty, setQty] = useState<number>(10);
  const [unitCost, setUnitCost] = useState<number>(products[0]?.costPrice || 0);
  const [toZone, setToZone] = useState<WarehouseZone>(products[0]?.zone || ZONES[0]);
  const [supplierName, setSupplierName] = useState<string>('');
  const [batchNumber, setBatchNumber] = useState<string>('');
  const [reason, setReason] = useState<string>('Плановая поставка на склад');
  const [responsible, setResponsible] = useState<string>('Ержигит Т.');

  // Audit state
  const [auditZone, setAuditZone] = useState<WarehouseZone | 'Все зоны'>('Все зоны');
  const [auditResponsible, setAuditResponsible] = useState('Ержигит Т.');
  const [auditCounts, setAuditCounts] = useState<Record<string, number>>({});

  useEffect(() => {
    if (preselectedProductId) {
      const target = products.find((p) => p.id === preselectedProductId);
      if (target) {
        setActiveTab('operation');
        setOpType('receipt');
        setProductId(target.id);
        setUnitCost(target.costPrice);
        setToZone(target.zone);
        setQty(Math.max(1, target.minStock * 2 - target.quantity));
        setReason('Пополнение до неснижаемого остатка');
      }
      onClearPreselect();
    }
  }, [preselectedProductId, products, onClearPreselect]);

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === productId),
    [products, productId]
  );

  const suppliers = useMemo(
    () => counterparties.filter((c) => c.type === 'supplier' || c.type === 'both'),
    [counterparties]
  );

  const handleProductChange = (newId: string) => {
    setProductId(newId);
    const p = products.find((item) => item.id === newId);
    if (p) {
      setUnitCost(p.costPrice);
      setToZone(p.zone);
      setBatchNumber(p.batchNumber);
    }
  };

  const handleOpTypeChange = (nextType: 'receipt' | 'writeoff' | 'transfer') => {
    setOpType(nextType);
    if (nextType === 'receipt') setReason('Поступление от поставщика по УПД');
    if (nextType === 'writeoff') setReason('Техническое списание / производственный брак');
    if (nextType === 'transfer') setReason('Перемещение между складскими секциями');
  };

  const handleSubmitOperation = (e: React.FormEvent) => {
    e.preventDefault();
    const res = onRecordMovement({
      type: opType,
      productId,
      qty,
      unitCost: opType === 'receipt' ? unitCost : undefined,
      toZone: opType !== 'writeoff' ? toZone : undefined,
      counterpartyName: opType === 'receipt' ? supplierName || undefined : undefined,
      reason,
      responsible,
      batchNumber: opType === 'receipt' ? batchNumber : undefined,
    });
    if (!res.ok) {
      onNotify('error', res.error || 'Ошибка проведения документа');
      return;
    }
    onNotify('success', 'Складская операция проведена и записана в журнал');
    setActiveTab('journal');
  };

  const filteredMovements = useMemo(() => {
    const q = search.trim().toLowerCase();
    return movements.filter((m) => {
      if (typeFilter !== 'all' && m.type !== typeFilter) return false;
      if (!q) return true;
      return (
        m.docNumber.toLowerCase().includes(q) ||
        m.productName.toLowerCase().includes(q) ||
        m.sku.toLowerCase().includes(q) ||
        m.reason.toLowerCase().includes(q) ||
        (m.counterpartyName || '').toLowerCase().includes(q)
      );
    });
  }, [movements, search, typeFilter]);

  const auditProducts = useMemo(() => {
    return products.filter((p) => auditZone === 'Все зоны' || p.zone === auditZone);
  }, [products, auditZone]);

  const auditDiscrepancies = useMemo(() => {
    let count = 0;
    let valueDiff = 0;
    for (const p of auditProducts) {
      const actual = auditCounts[p.id] ?? p.quantity;
      const diff = actual - p.quantity;
      if (diff !== 0) {
        count += 1;
        valueDiff += diff * p.costPrice;
      }
    }
    return { count, valueDiff };
  }, [auditProducts, auditCounts]);

  const handleExportMovementsCsv = () => {
    downloadCsv(
      `dvizhenie_tmc_${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Документ',
        'Дата',
        'Тип операции',
        'SKU',
        'Наименование',
        'Изменение',
        'Ед.',
        'Учетная цена',
        'Зона',
        'Контрагент / Основание',
        'Ответственный',
      ],
      filteredMovements.map((m) => [
        m.docNumber,
        formatDateTime(m.createdAt),
        TYPE_LABELS[m.type],
        m.sku,
        m.productName,
        m.qtyDelta,
        m.unit,
        m.unitCost,
        m.toZone || m.fromZone || '—',
        m.counterpartyName ? `${m.counterpartyName} — ${m.reason}` : m.reason,
        m.responsible,
      ])
    );
    onNotify('success', 'Журнал движений выгружен в CSV');
  };

  // Weighted average preview for receipt
  const weightedCostPreview = useMemo(() => {
    if (!selectedProduct || opType !== 'receipt' || qty <= 0) return null;
    const totalOld = selectedProduct.quantity * selectedProduct.costPrice;
    const totalNew = qty * unitCost;
    const sumQty = selectedProduct.quantity + qty;
    return sumQty > 0 ? Math.round((totalOld + totalNew) / sumQty) : unitCost;
  }, [selectedProduct, opType, qty, unitCost]);

  return (
    <div className="space-y-5">
      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg">
          <button
            type="button"
            onClick={() => setActiveTab('journal')}
            className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'journal'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Журнал движений ({movements.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('operation')}
            className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'operation'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Приёмка / Списание / Перемещение
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('audit')}
            className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'audit'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Инвентаризация
          </button>
        </div>

        {activeTab === 'journal' && (
          <button
            type="button"
            onClick={handleExportMovementsCsv}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Экспорт CSV
          </button>
        )}
      </div>

      {/* TAB 1: Journal */}
      {activeTab === 'journal' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[220px] max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Поиск по документу, SKU, основанию..."
                className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </div>

            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as 'all' | MovementType)}
              className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-700 dark:text-slate-200"
            >
              <option value="all">Все типы операций</option>
              {Object.entries(TYPE_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    <th className="py-3 px-4">Документ / Дата</th>
                    <th className="py-3 px-4">Тип</th>
                    <th className="py-3 px-4">Позиция (SKU)</th>
                    <th className="py-3 px-4">Основание / Зона</th>
                    <th className="py-3 px-4 text-right">Количество</th>
                    <th className="py-3 px-4 text-right">Сумма (себест.)</th>
                    <th className="py-3 px-4">Ответств.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                  {filteredMovements.map((m) => (
                    <tr
                      key={m.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-mono font-medium text-slate-900 dark:text-slate-100">
                          {m.docNumber}
                        </div>
                        <div className="font-mono text-xs text-slate-400">
                          {formatDateTime(m.createdAt)}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs font-medium whitespace-nowrap">
                        <span
                          className={
                            m.type === 'receipt'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : m.type === 'writeoff'
                                ? 'text-red-600 dark:text-red-400'
                                : m.type === 'transfer'
                                  ? 'text-blue-600 dark:text-blue-400'
                                  : 'text-slate-700 dark:text-slate-300'
                          }
                        >
                          {TYPE_LABELS[m.type]}
                        </span>
                      </td>
                      <td className="py-3 px-4 max-w-[260px]">
                        <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                          {m.productName}
                        </div>
                        <div className="font-mono text-xs text-slate-400">{m.sku}</div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300">
                        <div>{m.reason}</div>
                        <div className="text-slate-400 mt-0.5">
                          {m.fromZone && m.toZone && m.fromZone !== m.toZone
                            ? `${m.fromZone} → ${m.toZone}`
                            : m.toZone || m.fromZone || ''}
                          {m.counterpartyName ? ` · ${m.counterpartyName}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums whitespace-nowrap">
                        <span
                          className={
                            m.type === 'transfer'
                              ? 'text-blue-600 dark:text-blue-400'
                              : m.qtyDelta > 0
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-slate-800 dark:text-slate-200'
                          }
                        >
                          {m.type === 'transfer'
                            ? `${m.qtyDelta} ${m.unit}`
                            : `${m.qtyDelta > 0 ? '+' : ''}${m.qtyDelta} ${m.unit}`}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                        {formatCurrency(Math.abs(m.qtyDelta) * m.unitCost)}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {m.responsible}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Create Receipt / Writeoff / Transfer */}
      {activeTab === 'operation' && (
        <form
          onSubmit={handleSubmitOperation}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg max-w-3xl overflow-hidden"
        >
          <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Регистрация складского документа
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Приёмка автоматически пересчитывает средневзвешенную себестоимость позиции
            </p>
          </div>

          <div className="p-6 space-y-5 text-sm">
            {/* Operation Type Selector */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => handleOpTypeChange('receipt')}
                className={`flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium rounded-lg border transition-colors ${
                  opType === 'receipt'
                    ? 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300'
                    : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <PackagePlus className="w-4 h-4" />
                Приход на склад
              </button>
              <button
                type="button"
                onClick={() => handleOpTypeChange('writeoff')}
                className={`flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium rounded-lg border transition-colors ${
                  opType === 'writeoff'
                    ? 'border-red-600 bg-red-50/70 dark:bg-red-950/40 text-red-800 dark:text-red-300'
                    : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <PackageMinus className="w-4 h-4" />
                Акт списания
              </button>
              <button
                type="button"
                onClick={() => handleOpTypeChange('transfer')}
                className={`flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium rounded-lg border transition-colors ${
                  opType === 'transfer'
                    ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40 text-blue-800 dark:text-blue-300'
                    : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <ArrowLeftRight className="w-4 h-4" />
                Перемещение зоны
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Номенклатурная позиция
                </label>
                <select
                  value={productId}
                  onChange={(e) => handleProductChange(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      [{p.sku}] {p.name} (остаток: {p.quantity} {p.unit})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Количество ({selectedProduct?.unit || 'шт'})
                </label>
                <input
                  type="number"
                  min={1}
                  step="any"
                  required
                  value={qty}
                  onChange={(e) => setQty(Number(e.target.value) || 0)}
                  className="w-full px-3 py-2 font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                />
              </div>

              {opType === 'receipt' && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Цена закупки за ед. (₽)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    required
                    value={unitCost}
                    onChange={(e) => setUnitCost(Number(e.target.value) || 0)}
                    className="w-full px-3 py-2 font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                  {weightedCostPreview !== null && (
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 block font-mono">
                      Новая средневзвешенная себест.: {formatCurrency(weightedCostPreview)}
                    </span>
                  )}
                </div>
              )}

              {opType !== 'writeoff' && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Целевая зона хранения
                  </label>
                  <select
                    value={toZone}
                    onChange={(e) => setToZone(e.target.value as WarehouseZone)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                  >
                    {ZONES.map((z) => (
                      <option key={z} value={z}>
                        {z}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {opType === 'receipt' && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Поставщик
                    </label>
                    <select
                      value={supplierName}
                      onChange={(e) => setSupplierName(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                    >
                      <option value="">Без привязки к поставщику</option>
                      {suppliers.map((s) => (
                        <option key={s.id} value={s.name}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Номер партии
                    </label>
                    <input
                      type="text"
                      value={batchNumber}
                      onChange={(e) => setBatchNumber(e.target.value)}
                      placeholder="П-2026-..."
                      className="w-full px-3 py-2 font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Ответственный сотрудник
                </label>
                <input
                  type="text"
                  required
                  value={responsible}
                  onChange={(e) => setResponsible(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Основание / номер первичного документа
                </label>
                <input
                  type="text"
                  required
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>
          </div>

          <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => setActiveTab('journal')}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800"
            >
              Отмена
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700"
            >
              Провести операцию
            </button>
          </div>
        </form>
      )}

      {/* TAB 3: Inventory Audit */}
      {activeTab === 'audit' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Сличительная ведомость инвентаризации
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Введите фактическое наличие по результатам пересчета; расхождения будут скорректированы актом
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <select
                  value={auditZone}
                  onChange={(e) => setAuditZone(e.target.value as WarehouseZone | 'Все зоны')}
                  className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-700 dark:text-slate-200"
                >
                  <option value="Все зоны">Все зоны склада</option>
                  {ZONES.map((z) => (
                    <option key={z} value={z}>
                      {z}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={auditResponsible}
                  onChange={(e) => setAuditResponsible(e.target.value)}
                  placeholder="Председатель комиссии"
                  className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 w-40"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    <th className="py-3 px-4">Артикул / Позиция</th>
                    <th className="py-3 px-4">Ячейка</th>
                    <th className="py-3 px-4 text-right">Учетный остаток</th>
                    <th className="py-3 px-4 text-right">Фактический пересчет</th>
                    <th className="py-3 px-4 text-right">Расхождение</th>
                    <th className="py-3 px-4 text-right">Отклонение (₽)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                  {auditProducts.map((p) => {
                    const actual = auditCounts[p.id] ?? p.quantity;
                    const diff = actual - p.quantity;
                    return (
                      <tr key={p.id}>
                        <td className="py-2.5 px-4">
                          <div className="font-medium text-slate-900 dark:text-slate-100">
                            {p.name}
                          </div>
                          <div className="font-mono text-xs text-slate-400">{p.sku}</div>
                        </td>
                        <td className="py-2.5 px-4 font-mono text-xs text-slate-500 dark:text-slate-400">
                          {p.binLocation}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          {formatNumber(p.quantity)} {p.unit}
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          <input
                            type="number"
                            min={0}
                            step="any"
                            value={actual}
                            onChange={(e) =>
                              setAuditCounts((prev) => ({
                                ...prev,
                                [p.id]: Math.max(0, Number(e.target.value) || 0),
                              }))
                            }
                            className="w-24 px-2.5 py-1 text-right font-mono text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                          />
                        </td>
                        <td
                          className={`py-2.5 px-4 text-right font-mono font-semibold tabular-nums ${
                            diff === 0
                              ? 'text-slate-400'
                              : diff > 0
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-red-600 dark:text-red-400'
                          }`}
                        >
                          {diff === 0 ? '0' : `${diff > 0 ? '+' : ''}${diff} ${p.unit}`}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300">
                          {diff === 0 ? '—' : formatCurrency(diff * p.costPrice)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex flex-wrap items-center justify-between gap-4">
              <div className="text-xs text-slate-600 dark:text-slate-400 flex items-center gap-4">
                <span>Позиций к сверке: {auditProducts.length}</span>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-slate-900 dark:text-slate-100">
                  Расхождений: {auditDiscrepancies.count} ({formatCurrency(auditDiscrepancies.valueDiff)})
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  onApplyAudit(auditZone, auditResponsible, auditCounts);
                  setAuditCounts({});
                  onNotify('success', 'Акт инвентаризации проведен, учетные остатки обновлены');
                }}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700"
              >
                <ClipboardCheck className="w-4 h-4" />
                Провести акт инвентаризации
              </button>
            </div>
          </div>

          {/* Audit History */}
          {audits.length > 0 && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 text-sm font-semibold text-slate-900 dark:text-slate-100">
                Архив проведенных инвентаризаций
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {audits.map((a) => (
                  <div key={a.id} className="px-5 py-3 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                        {a.docNumber}
                      </span>
                      <span className="mx-2 text-slate-400">·</span>
                      <span className="text-slate-600 dark:text-slate-300">{a.zone}</span>
                      <span className="mx-2 text-slate-400">·</span>
                      <span className="text-slate-400">{formatDateTime(a.createdAt)}</span>
                    </div>
                    <div className="font-mono tabular-nums flex items-center gap-4">
                      <span className="text-slate-500">Проверено: {a.totalItemsChecked}</span>
                      <span className="text-slate-700 dark:text-slate-300">
                        Расхождений: {a.discrepanciesCount} ({formatCurrency(a.netValueDiff)})
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
