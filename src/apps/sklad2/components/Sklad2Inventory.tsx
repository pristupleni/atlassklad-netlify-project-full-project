import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  ClipboardCheck,
  Database,
  LayoutGrid,
  List,
  Plus,
  QrCode,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  AddedItemDbRecord,
  AuditRecord2,
  CurrencyCode,
  ExchangeRates,
  ProductListViewMode,
  Sklad2Counterparty,
  Sklad2Product,
} from '../types';
import { convertFromKgs, convertToKgs, formatMoney } from '../utils/currency';
import { formatDateTimeFull } from '../utils/qrAndSync';
import { QrCodeSvg } from './QrCodeSvg';

interface Sklad2InventoryProps {
  mode: 'inventory' | 'added_db';
  currency: CurrencyCode;
  rates: ExchangeRates;
  products: Sklad2Product[];
  addedDb: AddedItemDbRecord[];
  audits: AuditRecord2[];
  counterparties: Sklad2Counterparty[];
  canEdit: boolean;
  onSaveProduct: (
    data: Omit<Sklad2Product, 'id' | 'addedAt' | 'recommendedReorderDate'> & {
      id?: string;
      qtyToAdd?: number;
    },
    source: 'manual' | 'qr'
  ) => void;
  onDeleteProduct: (id: string) => void;
  onApplyAudit: (zone: string, counts: Record<string, number>) => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

function BarcodeMiniSvg({ code }: { code: string }) {
  const digits = code.replace(/[^A-Za-z0-9]/g, '') || '000000';
  const bars: { x: number; w: number }[] = [];
  let x = 2;
  for (let i = 0; i < Math.min(28, digits.length * 3); i++) {
    const ch = digits.charCodeAt(i % digits.length);
    const w = (ch % 3) + 1;
    bars.push({ x, w });
    x += w + ((ch % 2) + 1);
  }
  return (
    <div className="inline-flex flex-col items-center bg-white px-2.5 py-1.5 rounded border border-slate-200">
      <svg viewBox={`0 0 ${x + 2} 32`} className="w-36 h-7" role="img" aria-label={`Штрихкод ${code}`}>
        {bars.map((b, idx) => (
          <rect key={idx} x={b.x} y={2} width={b.w} height={28} fill="#0F172A" />
        ))}
      </svg>
      <span className="font-mono text-[10px] tracking-[0.14em] text-slate-800 mt-0.5">{code}</span>
    </div>
  );
}

export function Sklad2Inventory({
  mode,
  currency,
  rates,
  products,
  addedDb,
  audits,
  counterparties,
  canEdit,
  onSaveProduct,
  onDeleteProduct,
  onApplyAudit,
  onNotify,
}: Sklad2InventoryProps) {
  const [inventorySubMode, setInventorySubMode] = useState<'stock' | 'audit'>('stock');
  const [viewMode, setViewMode] = useState<ProductListViewMode>('detailed');
  const [search, setSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'manual' | 'qr'>('all');

  // Audit state
  const [auditZone, setAuditZone] = useState('Все зоны');
  const [auditCounts, setAuditCounts] = useState<Record<string, number>>({});

  // Add / Edit modal
  const [modalOpen, setModalOpen] = useState(false);
  const [formSource, setFormSource] = useState<'manual' | 'qr'>('manual');
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [qrCode, setQrCode] = useState('');
  const [category, setCategory] = useState('Электрооборудование');
  const [unit, setUnit] = useState<Sklad2Product['unit']>('шт');
  const [quantity, setQuantity] = useState(10);
  const [minStock, setMinStock] = useState(5);
  const [dailySalesRate, setDailySalesRate] = useState(0.8);
  const [costInput, setCostInput] = useState(1000);
  const [sellInput, setSellInput] = useState(1500);
  const [zone, setZone] = useState('Секция А (Силовая)');
  const [supplierId, setSupplierId] = useState('');
  const [specs, setSpecs] = useState('');

  // QR Scanner modal
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannedText, setScannedText] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [qrPreviewProduct, setQrPreviewProduct] = useState<Sklad2Product | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const sellers = useMemo(
    () => counterparties.filter((c) => c.role === 'seller' || c.role === 'both'),
    [counterparties]
  );

  const zonesList = useMemo(
    () => Array.from(new Set(products.map((p) => p.zone))),
    [products]
  );

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => stopCamera();
  }, []);

  const startCamera = async () => {
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        onNotify('error', 'Камера недоступна в текущем браузере, используйте ручной ввод QR-кода');
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setCameraActive(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch {
      onNotify('error', 'Не удалось получить доступ к камере — введите или выберите QR-код ниже');
    }
  };

  const openManualAdd = () => {
    setFormSource('manual');
    setEditingId(undefined);
    const code = `SKU-${Math.floor(1000 + Math.random() * 8999)}`;
    setSku(code);
    setQrCode(`ATLAS:${code}:NEW`);
    setName('');
    setQuantity(10);
    setMinStock(4);
    setDailySalesRate(0.7);
    setCostInput(Math.round(convertFromKgs(2500, currency, rates)));
    setSellInput(Math.round(convertFromKgs(3600, currency, rates)));
    setSupplierId(sellers[0]?.id || '');
    setSpecs('');
    setModalOpen(true);
  };

  const openEdit = (p: Sklad2Product) => {
    setFormSource(p.addedVia);
    setEditingId(p.id);
    setSku(p.sku);
    setQrCode(p.qrCode);
    setName(p.name);
    setCategory(p.category);
    setUnit(p.unit);
    setQuantity(p.quantity);
    setMinStock(p.minStock);
    setDailySalesRate(p.dailySalesRate);
    setCostInput(Number(convertFromKgs(p.costPrice, currency, rates).toFixed(2)));
    setSellInput(Number(convertFromKgs(p.sellPrice, currency, rates).toFixed(2)));
    setZone(p.zone);
    setSupplierId(p.supplierId);
    setSpecs(p.specs);
    setModalOpen(true);
  };

  const applyScannedQrPayload = (payload: string) => {
    const clean = payload.trim();
    if (!clean) return;
    stopCamera();
    setScannerOpen(false);

    const existing = products.find(
      (p) => p.qrCode.toLowerCase() === clean.toLowerCase() || p.sku.toLowerCase() === clean.toLowerCase()
    );

    if (existing) {
      setFormSource('qr');
      setEditingId(existing.id);
      setSku(existing.sku);
      setQrCode(existing.qrCode);
      setName(existing.name);
      setCategory(existing.category);
      setUnit(existing.unit);
      setQuantity(existing.quantity + 5);
      setMinStock(existing.minStock);
      setDailySalesRate(existing.dailySalesRate);
      setCostInput(Number(convertFromKgs(existing.costPrice, currency, rates).toFixed(2)));
      setSellInput(Number(convertFromKgs(existing.sellPrice, currency, rates).toFixed(2)));
      setZone(existing.zone);
      setSupplierId(existing.supplierId);
      setSpecs(existing.specs);
      onNotify('success', `QR распознан: «${existing.name}» (+5 ${existing.unit} к приходу)`);
      setModalOpen(true);
      return;
    }

    const parts = clean.split(':');
    setFormSource('qr');
    setEditingId(undefined);
    setQrCode(clean);
    setSku(parts[1] || `QR-${Math.floor(1000 + Math.random() * 8999)}`);
    setName(parts[2] ? `Товар ${parts[2]}` : `Товар по QR (${clean.slice(0, 18)})`);
    setQuantity(12);
    setMinStock(4);
    setDailySalesRate(0.8);
    setCostInput(Math.round(convertFromKgs(1800, currency, rates)));
    setSellInput(Math.round(convertFromKgs(2600, currency, rates)));
    setSupplierId(sellers[0]?.id || '');
    setSpecs(`Добавлено через QR-сканер: ${clean}`);
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !sku.trim()) {
      onNotify('error', 'Заполните наименование и SKU');
      return;
    }

    const costKgs = Math.round(convertToKgs(costInput, currency, rates));
    const sellKgs = Math.round(convertToKgs(sellInput, currency, rates));
    const prevProd = editingId ? products.find((p) => p.id === editingId) : undefined;
    const qtyDelta = prevProd ? Math.max(0, quantity - prevProd.quantity) : quantity;

    onSaveProduct(
      {
        id: editingId,
        sku: sku.trim(),
        qrCode: qrCode.trim() || `ATLAS:${sku.trim()}`,
        name: name.trim(),
        category,
        unit,
        quantity: Math.max(0, quantity),
        minStock: Math.max(0, minStock),
        dailySalesRate: Math.max(0.1, dailySalesRate),
        costPrice: costKgs,
        sellPrice: sellKgs,
        zone,
        supplierId,
        specs: specs.trim(),
        addedVia: formSource,
        qtyToAdd: qtyDelta > 0 ? qtyDelta : quantity,
      },
      formSource
    );
    setModalOpen(false);
    onNotify(
      'success',
      `Товар записан в склад и отдельную базу (${formSource === 'qr' ? 'QR' : 'ручной ввод'})`
    );
  };

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (sourceFilter !== 'all' && p.addedVia !== sourceFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.qrCode.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [products, search, sourceFilter]);

  const filteredAddedDb = useMemo(() => {
    const q = search.trim().toLowerCase();
    return addedDb.filter((r) => {
      if (sourceFilter !== 'all' && r.source !== sourceFilter) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.sku.toLowerCase().includes(q) ||
        r.qrPayload.toLowerCase().includes(q)
      );
    });
  }, [addedDb, search, sourceFilter]);

  const auditProducts = useMemo(
    () => products.filter((p) => auditZone === 'Все зоны' || p.zone === auditZone),
    [products, auditZone]
  );

  const auditDiffSummary = useMemo(() => {
    let count = 0;
    let diffKgs = 0;
    for (const p of auditProducts) {
      const actual = auditCounts[p.id] ?? p.quantity;
      const diff = actual - p.quantity;
      if (diff !== 0) {
        count += 1;
        diffKgs += diff * p.costPrice;
      }
    }
    return { count, diffKgs };
  }, [auditProducts, auditCounts]);

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {mode === 'inventory' && (
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => setInventorySubMode('stock')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md min-h-[38px] ${
                  inventorySubMode === 'stock'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Товары ({products.length})
              </button>
              <button
                type="button"
                onClick={() => setInventorySubMode('audit')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md min-h-[38px] ${
                  inventorySubMode === 'audit'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <ClipboardCheck className="w-3.5 h-3.5" />
                Инвентаризация
              </button>
            </div>
          )}

          <div className="relative flex-1 min-w-[200px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Поиск по названию, SKU, QR-коду..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 min-h-[42px]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {mode === 'inventory' && inventorySubMode === 'stock' && (
              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                <button
                  type="button"
                  onClick={() => setViewMode('detailed')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md min-h-[36px] ${
                    viewMode === 'detailed'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  Подробный
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('compact')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md min-h-[36px] ${
                    viewMode === 'compact'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <List className="w-3.5 h-3.5" />
                  Компактный
                </button>
              </div>
            )}

            {canEdit && (
              <>
                <button
                  type="button"
                  onClick={() => setScannerOpen(true)}
                  className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 min-h-[42px] whitespace-nowrap"
                >
                  <Camera className="w-4 h-4" />
                  Сканировать QR
                </button>
                <button
                  type="button"
                  onClick={openManualAdd}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 min-h-[42px] whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  Добавить вручную
                </button>
              </>
            )}
          </div>
        </div>

        {(mode === 'added_db' || inventorySubMode === 'stock') && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg overflow-x-auto">
              {(
                [
                  ['all', 'Все источники'],
                  ['manual', 'Ручной ввод'],
                  ['qr', 'QR-сканирование'],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setSourceFilter(k)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap min-h-[34px] ${
                    sourceFilter === k
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="text-xs text-slate-500 dark:text-slate-400">
              {mode === 'added_db'
                ? `Отдельная база поступлений: ${filteredAddedDb.length} записей`
                : `Позиций на складе: ${filteredProducts.length}`}
            </div>
          </div>
        )}
      </div>

      {/* MODE A: Added/QR Separate Database */}
      {mode === 'added_db' ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-4 sm:px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2">
            <Database className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Отдельная база добавленных и отсканированных товаров
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Фиксирует дату/время добавления, способ, количество и дату желаемого закупа
              </p>
            </div>
          </div>

          {/* Mobile cards */}
          <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
            {filteredAddedDb.map((rec) => (
              <div key={rec.id} className="p-4 space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <span
                    className={`font-semibold ${
                      rec.source === 'qr'
                        ? 'text-blue-600 dark:text-blue-400'
                        : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    {rec.source === 'qr' ? 'QR-сканер' : 'Ручной текст'}
                  </span>
                  <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                    +{rec.qtyAdded} {rec.unit}
                  </span>
                </div>
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">{rec.name}</div>
                <div className="font-mono text-slate-500">{rec.qrPayload}</div>
                <div className="flex justify-between font-mono text-[11px] text-slate-400 pt-1">
                  <span>{formatDateTimeFull(rec.addedAt)}</span>
                  <span className="text-amber-700 dark:text-amber-400">Закуп: {rec.recommendedReorderDate}</span>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4">Дата и время добавления</th>
                  <th className="py-3 px-4">Способ</th>
                  <th className="py-3 px-4">Товар / SKU</th>
                  <th className="py-3 px-4">QR-строка</th>
                  <th className="py-3 px-4 text-right">Добавлено</th>
                  <th className="py-3 px-4 text-right">Желат. закуп до</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {filteredAddedDb.map((rec) => (
                  <tr key={rec.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4 font-mono text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {formatDateTimeFull(rec.addedAt)}
                    </td>
                    <td className="py-3 px-4 text-xs font-medium whitespace-nowrap">
                      <span
                        className={
                          rec.source === 'qr'
                            ? 'text-blue-600 dark:text-blue-400'
                            : 'text-emerald-700 dark:text-emerald-400'
                        }
                      >
                        {rec.source === 'qr' ? 'QR-сканер' : 'Ручной текст'}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900 dark:text-slate-100">{rec.name}</div>
                      <div className="font-mono text-xs text-slate-400">{rec.sku}</div>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-500 dark:text-slate-400">
                      {rec.qrPayload}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums whitespace-nowrap">
                      +{rec.qtyAdded} {rec.unit}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs text-amber-700 dark:text-amber-400 whitespace-nowrap">
                      {rec.recommendedReorderDate}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : inventorySubMode === 'audit' ? (
        /* MODE C: Inventory Audit / Stocktaking */
        <div className="space-y-5">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100">
                  Сличительная ведомость инвентаризации
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Укажите фактический остаток; расхождения скорректируют склад автоматически
                </p>
              </div>
              <select
                value={auditZone}
                onChange={(e) => setAuditZone(e.target.value)}
                className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg min-h-[42px]"
              >
                <option value="Все зоны">Все зоны склада</option>
                {zonesList.map((z) => (
                  <option key={z} value={z}>
                    {z}
                  </option>
                ))}
              </select>
            </div>

            {/* Mobile Audit Cards */}
            <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
              {auditProducts.map((p) => {
                const actual = auditCounts[p.id] ?? p.quantity;
                const diff = actual - p.quantity;
                return (
                  <div key={p.id} className="p-4 space-y-2.5 text-xs">
                    <div className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                      {p.name}
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-mono text-slate-500">
                        По учету: {p.quantity} {p.unit}
                      </span>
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
                        className="w-28 px-3 py-2 text-right font-mono text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg min-h-[42px]"
                      />
                    </div>
                    {diff !== 0 && (
                      <div
                        className={`font-mono font-semibold ${
                          diff > 0 ? 'text-emerald-600' : 'text-red-600'
                        }`}
                      >
                        Расхождение: {diff > 0 ? `+${diff}` : diff} {p.unit} (
                        {formatMoney(diff * p.costPrice, currency, rates)})
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Desktop Audit Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 text-[11px] font-semibold text-slate-500">
                    <th className="py-3 px-4">Товар / SKU</th>
                    <th className="py-3 px-4">Зона</th>
                    <th className="py-3 px-4 text-right">Учетный остаток</th>
                    <th className="py-3 px-4 text-right">Факт</th>
                    <th className="py-3 px-4 text-right">Расхождение</th>
                    <th className="py-3 px-4 text-right">Сумма ({currency})</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {auditProducts.map((p) => {
                    const actual = auditCounts[p.id] ?? p.quantity;
                    const diff = actual - p.quantity;
                    return (
                      <tr key={p.id}>
                        <td className="py-2.5 px-4">
                          <div className="font-medium text-slate-900 dark:text-slate-100">{p.name}</div>
                          <div className="font-mono text-xs text-slate-400">{p.sku}</div>
                        </td>
                        <td className="py-2.5 px-4 text-xs text-slate-500">{p.zone}</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                          {p.quantity} {p.unit}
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
                            className="w-24 px-2.5 py-1.5 text-right font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md"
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
                        <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums">
                          {diff === 0 ? '—' : formatMoney(diff * p.costPrice, currency, rates)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="px-4 sm:px-5 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-slate-600 dark:text-slate-400">
                Позиций: {auditProducts.length} · Расхождений:{' '}
                <strong className="text-slate-900 dark:text-slate-100">
                  {auditDiffSummary.count} ({formatMoney(auditDiffSummary.diffKgs, currency, rates)})
                </strong>
              </div>
              <button
                type="button"
                disabled={!canEdit}
                onClick={() => {
                  onApplyAudit(auditZone, auditCounts);
                  setAuditCounts({});
                  onNotify('success', 'Инвентаризация проведена, остатки на складе обновлены');
                }}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-40 min-h-[44px]"
              >
                <ClipboardCheck className="w-4 h-4" />
                Провести акт ревизии
              </button>
            </div>
          </div>

          {audits.length > 0 && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 text-sm font-semibold">
                Архив проведенных инвентаризаций ({audits.length})
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {audits.map((a) => (
                  <div key={a.id} className="px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-mono font-semibold">{a.docNumber}</span>
                      <span className="mx-2 text-slate-400">·</span>
                      <span>{a.zone}</span>
                      <span className="mx-2 text-slate-400">·</span>
                      <span className="font-mono text-slate-400">{formatDateTimeFull(a.createdAt)}</span>
                    </div>
                    <div className="font-mono tabular-nums">
                      Проверено: {a.totalChecked} · Расх.: {a.discrepancies} (
                      {formatMoney(a.netDiffKgs, currency, rates)})
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : viewMode === 'detailed' ? (
        /* MODE B1: Detailed Cards View */
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredProducts.map((p) => {
            const isLow = p.quantity <= p.minStock;
            return (
              <div
                key={p.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-mono">{p.sku}</span>
                      <span aria-hidden="true">·</span>
                      <span>{p.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>{p.addedVia === 'qr' ? 'QR' : 'Ручной'}</span>
                    </div>
                    <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 mt-1">
                      {p.name}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                      {p.specs}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setQrPreviewProduct(p)}
                    className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0 min-h-[44px] min-w-[44px] flex items-center justify-center"
                    title="Показать QR и штрихкод"
                  >
                    <QrCode className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                  <div>
                    <span className="text-slate-400 block">Остаток / Мин.</span>
                    <span
                      className={`font-mono font-semibold tabular-nums ${
                        isLow ? 'text-amber-700 dark:text-amber-400' : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {p.quantity} / {p.minStock} {p.unit}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Продажа ({currency})</span>
                    <span className="font-mono font-semibold text-blue-600 dark:text-blue-400 tabular-nums">
                      {formatMoney(p.sellPrice, currency, rates)}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Добавлен</span>
                    <span className="font-mono text-slate-700 dark:text-slate-300">
                      {formatDateTimeFull(p.addedAt)}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Закуп до</span>
                    <span className="font-mono font-medium text-amber-700 dark:text-amber-400">
                      {p.recommendedReorderDate}
                    </span>
                  </div>
                </div>

                {canEdit && (
                  <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                    <span className="text-slate-400 truncate">{p.zone}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEdit(p)}
                        className="px-3.5 py-2 rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[38px]"
                      >
                        Изменить
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteProduct(p.id)}
                        className="p-2 rounded-md text-slate-400 hover:text-red-600 min-w-[38px] min-h-[38px] flex items-center justify-center"
                        title="Удалить"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        /* MODE B2: Compact View (Mobile condensed rows + Desktop table) */
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
            {filteredProducts.map((p) => (
              <div key={p.id} className="p-3.5 flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <div className="font-medium text-slate-900 dark:text-slate-100 truncate">{p.name}</div>
                  <div className="font-mono text-slate-400">
                    {p.sku} · {p.quantity} {p.unit} · Закуп: {p.recommendedReorderDate}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono font-semibold">{formatMoney(p.sellPrice, currency, rates)}</span>
                  <button
                    type="button"
                    onClick={() => setQrPreviewProduct(p)}
                    className="p-2 rounded border border-slate-200 dark:border-slate-700 min-w-[38px] min-h-[38px] flex items-center justify-center"
                  >
                    <QrCode className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-4">SKU / Наименование</th>
                  <th className="py-2.5 px-4">Добавлен</th>
                  <th className="py-2.5 px-4">Закуп до</th>
                  <th className="py-2.5 px-4 text-right">Остаток</th>
                  <th className="py-2.5 px-4 text-right">Закуп</th>
                  <th className="py-2.5 px-4 text-right">Продажа</th>
                  <th className="py-2.5 px-4 text-right">QR / Ред.</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {filteredProducts.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 px-4">
                      <span className="font-mono text-slate-400 mr-2">{p.sku}</span>
                      <span className="font-medium text-slate-900 dark:text-slate-100">{p.name}</span>
                    </td>
                    <td className="py-2.5 px-4 font-mono text-slate-500 whitespace-nowrap">
                      {formatDateTimeFull(p.addedAt)}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-amber-700 dark:text-amber-400 whitespace-nowrap">
                      {p.recommendedReorderDate}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums whitespace-nowrap">
                      {p.quantity} {p.unit}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-slate-500 tabular-nums whitespace-nowrap">
                      {formatMoney(p.costPrice, currency, rates)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums whitespace-nowrap">
                      {formatMoney(p.sellPrice, currency, rates)}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setQrPreviewProduct(p)}
                        className="p-1 text-slate-500 hover:text-blue-600 mr-1"
                        title="QR и штрихкод"
                      >
                        <QrCode className="w-3.5 h-3.5" />
                      </button>
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => openEdit(p)}
                          className="text-blue-600 dark:text-blue-400 hover:underline font-medium"
                        >
                          Ред.
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* QR Scanner Modal */}
      {scannerOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full overflow-hidden shadow-2xl">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Camera className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Сканирование QR-кода товара
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  stopCamera();
                  setScannerOpen(false);
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="aspect-video bg-slate-950 rounded-xl overflow-hidden relative flex items-center justify-center border border-slate-800">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className={`w-full h-full object-cover ${cameraActive ? 'block' : 'hidden'}`}
                />
                {!cameraActive && (
                  <div className="text-center p-4 space-y-3">
                    <QrCode className="w-10 h-10 text-slate-500 mx-auto" />
                    <button
                      type="button"
                      onClick={startCamera}
                      className="px-4 py-2.5 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 min-h-[42px]"
                    >
                      Включить камеру сканера
                    </button>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Строка QR / сканера штрихкода
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={scannedText}
                    onChange={(e) => setScannedText(e.target.value)}
                    placeholder="ATLAS:QR-INV-2200:2200W"
                    className="flex-1 px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg min-h-[42px]"
                  />
                  <button
                    type="button"
                    onClick={() => applyScannedQrPayload(scannedText)}
                    className="px-4 py-2 text-xs font-medium rounded-lg bg-slate-900 dark:bg-blue-600 text-white min-h-[42px]"
                  >
                    Принять
                  </button>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="text-[11px] text-slate-400 mb-2">Быстрая проверка на готовых QR-метках:</div>
                <div className="flex flex-wrap gap-1.5">
                  {products.slice(0, 3).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => applyScannedQrPayload(p.qrCode)}
                      className="px-2.5 py-1.5 text-[11px] font-mono rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      {p.sku}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      applyScannedQrPayload(`ATLAS:NEW-${Math.floor(100 + Math.random() * 899)}:Реле-220В`)
                    }
                    className="px-2.5 py-1.5 text-[11px] font-mono rounded border border-blue-200 dark:border-blue-800 text-blue-600 dark:text-blue-400"
                  >
                    + Новый QR
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* QR & Barcode Label Preview Modal */}
      {qrPreviewProduct && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-sm w-full p-6 text-center space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold">QR и штрихкод этикетка</span>
              <button
                type="button"
                onClick={() => setQrPreviewProduct(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <QrCodeSvg value={qrPreviewProduct.qrCode} size={160} label={qrPreviewProduct.qrCode} />
            <div className="flex justify-center">
              <BarcodeMiniSvg code={qrPreviewProduct.sku} />
            </div>
            <div className="text-xs space-y-1">
              <div className="font-semibold text-slate-900 dark:text-slate-100">
                {qrPreviewProduct.name}
              </div>
              <div className="font-mono text-slate-500">
                {formatMoney(qrPreviewProduct.sellPrice, currency, rates)} / {qrPreviewProduct.unit}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add/Edit Product Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSave}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-xl w-full max-h-[92vh] overflow-y-auto shadow-2xl"
          >
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  {editingId ? 'Обновление карточки товара' : 'Добавление товара в склад и базу'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Источник: {formSource === 'qr' ? 'QR-сканирование' : 'Ручной ввод'} · Дата закупа рассчитается автоматически
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Наименование товара *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Артикул (SKU) *
                </label>
                <input
                  type="text"
                  required
                  value={sku}
                  onChange={(e) => setSku(e.target.value)}
                  className="w-full px-3 py-2 font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  QR-код строка
                </label>
                <input
                  type="text"
                  value={qrCode}
                  onChange={(e) => setQrCode(e.target.value)}
                  className="w-full px-3 py-2 font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Количество ({unit})
                </label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={quantity}
                  onChange={(e) => setQuantity(Number(e.target.value) || 0)}
                  className="w-full px-3 py-2 font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Мин. порог
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={minStock}
                    onChange={(e) => setMinStock(Number(e.target.value) || 0)}
                    className="w-full px-3 py-2 font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Расход/день
                  </label>
                  <input
                    type="number"
                    min={0.1}
                    step="0.1"
                    value={dailySalesRate}
                    onChange={(e) => setDailySalesRate(Number(e.target.value) || 0.1)}
                    className="w-full px-3 py-2 font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Закупочная цена ({currency})
                </label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={costInput}
                  onChange={(e) => setCostInput(Number(e.target.value) || 0)}
                  className="w-full px-3 py-2 font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Цена продажи ({currency})
                </label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={sellInput}
                  onChange={(e) => setSellInput(Number(e.target.value) || 0)}
                  className="w-full px-3 py-2 font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Поставщик
                </label>
                <select
                  value={supplierId}
                  onChange={(e) => setSupplierId(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                >
                  <option value="">Без поставщика</option>
                  {sellers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Ед. изм. / Зона
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <select
                    value={unit}
                    onChange={(e) => setUnit(e.target.value as Sklad2Product['unit'])}
                    className="px-2 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                  >
                    <option value="шт">шт</option>
                    <option value="м">м</option>
                    <option value="кг">кг</option>
                    <option value="л">л</option>
                    <option value="уп">уп</option>
                    <option value="кор">кор</option>
                  </select>
                  <input
                    type="text"
                    value={zone}
                    onChange={(e) => setZone(e.target.value)}
                    className="col-span-2 px-2.5 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                  />
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Описание / технические характеристики
                </label>
                <textarea
                  rows={2}
                  value={specs}
                  onChange={(e) => setSpecs(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                />
              </div>
            </div>

            <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2 bg-slate-50 dark:bg-slate-950/60">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700"
              >
                Отмена
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700"
              >
                Сохранить в склад и базу
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
