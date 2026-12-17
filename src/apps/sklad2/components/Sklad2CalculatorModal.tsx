import { useMemo, useState } from 'react';
import { Calculator, X } from 'lucide-react';
import { CurrencyCode, ExchangeRates } from '../types';
import { CURRENCIES, convertFromKgs, convertToKgs } from '../utils/currency';

interface Sklad2CalculatorModalProps {
  open: boolean;
  currency: CurrencyCode;
  rates: ExchangeRates;
  onClose: () => void;
}

export function Sklad2CalculatorModal({
  open,
  currency,
  rates,
  onClose,
}: Sklad2CalculatorModalProps) {
  const [tab, setTab] = useState<'simple' | 'tech'>('simple');

  // Simple calculator state
  const [expr, setExpr] = useState('0');
  const [prevVal, setPrevVal] = useState<number | null>(null);
  const [op, setOp] = useState<string | null>(null);
  const [resetNext, setResetNext] = useState(false);

  // Tech accounting calculator state
  const [costPrice, setCostPrice] = useState(1200);
  const [markupPct, setMarkupPct] = useState(35);
  const [vatPct, setVatPct] = useState(12);
  const [boxes, setBoxes] = useState(4);
  const [perBox, setPerBox] = useState(25);
  const [looseQty, setLooseQty] = useState(8);
  const [dailyRate, setDailyRate] = useState(3);
  const [leadDays, setLeadDays] = useState(5);
  const [safetyDays, setSafetyDays] = useState(4);
  const [convertAmount, setConvertAmount] = useState(1000);
  const [fromCurr, setFromCurr] = useState<CurrencyCode>('USD');

  const techResults = useMemo(() => {
    const sellNoVat = costPrice * (1 + markupPct / 100);
    const sellWithVat = sellNoVat * (1 + vatPct / 100);
    const unitProfit = sellNoVat - costPrice;
    const marginPct = sellNoVat > 0 ? (unitProfit / sellNoVat) * 100 : 0;

    const totalUnits = boxes * perBox + looseQty;
    const batchCost = totalUnits * costPrice;
    const batchRevenue = totalUnits * sellNoVat;
    const reorderPoint = Math.ceil(dailyRate * (leadDays + safetyDays));

    const kgsVal = convertToKgs(convertAmount, fromCurr, rates);
    const targetVal = convertFromKgs(kgsVal, currency, rates);

    return {
      sellNoVat,
      sellWithVat,
      unitProfit,
      marginPct,
      totalUnits,
      batchCost,
      batchRevenue,
      reorderPoint,
      targetVal,
    };
  }, [costPrice, markupPct, vatPct, boxes, perBox, looseQty, dailyRate, leadDays, safetyDays, convertAmount, fromCurr, currency, rates]);

  if (!open) return null;

  const pressDigit = (d: string) => {
    if (resetNext || expr === '0') {
      setExpr(d === '.' ? '0.' : d);
      setResetNext(false);
    } else {
      if (d === '.' && expr.includes('.')) return;
      setExpr(expr + d);
    }
  };

  const compute = (a: number, b: number, operator: string) => {
    if (operator === '+') return a + b;
    if (operator === '-') return a - b;
    if (operator === '*') return a * b;
    if (operator === '/') return b !== 0 ? a / b : 0;
    return b;
  };

  const pressOp = (nextOp: string) => {
    const current = parseFloat(expr) || 0;
    if (prevVal !== null && op && !resetNext) {
      const res = compute(prevVal, current, op);
      setExpr(String(Number(res.toFixed(6))));
      setPrevVal(res);
    } else {
      setPrevVal(current);
    }
    setOp(nextOp);
    setResetNext(true);
  };

  const pressEquals = () => {
    if (prevVal === null || !op) return;
    const current = parseFloat(expr) || 0;
    const res = compute(prevVal, current, op);
    setExpr(String(Number(res.toFixed(6))));
    setPrevVal(null);
    setOp(null);
    setResetNext(true);
  };

  const pressPercent = () => {
    const current = parseFloat(expr) || 0;
    if (prevVal !== null) {
      setExpr(String(Number(((prevVal * current) / 100).toFixed(6))));
    } else {
      setExpr(String(Number((current / 100).toFixed(6))));
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full max-h-[92vh] overflow-y-auto shadow-2xl">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Calculator className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <h3 className="text-sm font-semibold">Калькулятор</h3>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => setTab('simple')}
                className={`px-3 py-1 text-xs font-medium rounded-md ${
                  tab === 'simple'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-500'
                }`}
              >
                Простой
              </button>
              <button
                type="button"
                onClick={() => setTab('tech')}
                className={`px-3 py-1 text-xs font-medium rounded-md ${
                  tab === 'tech'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-500'
                }`}
              >
                Для тех. учета
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {tab === 'simple' ? (
          <div className="p-5 space-y-4">
            <div className="p-4 rounded-xl bg-slate-950 text-white text-right">
              <div className="font-mono text-xs text-slate-400 h-4">
                {prevVal !== null ? `${prevVal} ${op || ''}` : ''}
              </div>
              <div className="font-mono text-3xl font-semibold tabular-nums truncate mt-1">
                {expr}
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2">
              {[
                { label: 'C', action: () => { setExpr('0'); setPrevVal(null); setOp(null); }, cls: 'bg-slate-100 dark:bg-slate-800 text-red-600' },
                { label: '⌫', action: () => setExpr(expr.length > 1 ? expr.slice(0, -1) : '0'), cls: 'bg-slate-100 dark:bg-slate-800' },
                { label: '%', action: pressPercent, cls: 'bg-slate-100 dark:bg-slate-800' },
                { label: '÷', action: () => pressOp('/'), cls: 'bg-blue-50 dark:bg-blue-950 text-blue-600 dark:text-blue-400' },
                ...['7', '8', '9'].map((d) => ({ label: d, action: () => pressDigit(d), cls: 'bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800' })),
                { label: '×', action: () => pressOp('*'), cls: 'bg-blue-50 dark:bg-blue-950 text-blue-600 dark:text-blue-400' },
                ...['4', '5', '6'].map((d) => ({ label: d, action: () => pressDigit(d), cls: 'bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800' })),
                { label: '−', action: () => pressOp('-'), cls: 'bg-blue-50 dark:bg-blue-950 text-blue-600 dark:text-blue-400' },
                ...['1', '2', '3'].map((d) => ({ label: d, action: () => pressDigit(d), cls: 'bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800' })),
                { label: '+', action: () => pressOp('+'), cls: 'bg-blue-50 dark:bg-blue-950 text-blue-600 dark:text-blue-400' },
                { label: '0', action: () => pressDigit('0'), cls: 'col-span-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800' },
                { label: '.', action: () => pressDigit('.'), cls: 'bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800' },
                { label: '=', action: pressEquals, cls: 'bg-blue-600 text-white' },
              ].map((btn, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={btn.action}
                  className={`py-3.5 rounded-xl font-mono text-base font-semibold transition-transform active:scale-95 min-h-[48px] ${btn.cls}`}
                >
                  {btn.label}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="p-5 space-y-5 text-xs">
            {/* Block 1: Margin, Markup & VAT */}
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="font-semibold text-slate-900 dark:text-slate-100">
                1. Наценка, маржа и НДС ({currency})
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <span className="text-slate-400 block mb-1">Закупка</span>
                  <input
                    type="number"
                    value={costPrice}
                    onChange={(e) => setCostPrice(Number(e.target.value) || 0)}
                    className="w-full px-2.5 py-1.5 font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                  />
                </div>
                <div>
                  <span className="text-slate-400 block mb-1">Наценка %</span>
                  <input
                    type="number"
                    value={markupPct}
                    onChange={(e) => setMarkupPct(Number(e.target.value) || 0)}
                    className="w-full px-2.5 py-1.5 font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                  />
                </div>
                <div>
                  <span className="text-slate-400 block mb-1">НДС %</span>
                  <input
                    type="number"
                    value={vatPct}
                    onChange={(e) => setVatPct(Number(e.target.value) || 0)}
                    className="w-full px-2.5 py-1.5 font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 font-mono">
                <div>
                  <span className="text-slate-400 block">Цена без НДС</span>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {techResults.sellNoVat.toFixed(1)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">С НДС</span>
                  <span className="font-semibold text-blue-600 dark:text-blue-400">
                    {techResults.sellWithVat.toFixed(1)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">Маржа / Прибыль</span>
                  <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                    {techResults.marginPct.toFixed(1)}% (+{techResults.unitProfit.toFixed(0)})
                  </span>
                </div>
              </div>
            </div>

            {/* Block 2: Packaging & Reorder Point */}
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="font-semibold text-slate-900 dark:text-slate-100">
                2. Фасовка / бухты и точка перезаказа
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <span className="text-slate-400 block mb-1">Коробок/бухт</span>
                  <input
                    type="number"
                    value={boxes}
                    onChange={(e) => setBoxes(Number(e.target.value) || 0)}
                    className="w-full px-2.5 py-1.5 font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                  />
                </div>
                <div>
                  <span className="text-slate-400 block mb-1">Внутри шт/м</span>
                  <input
                    type="number"
                    value={perBox}
                    onChange={(e) => setPerBox(Number(e.target.value) || 0)}
                    className="w-full px-2.5 py-1.5 font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                  />
                </div>
                <div>
                  <span className="text-slate-400 block mb-1">Россыпью</span>
                  <input
                    type="number"
                    value={looseQty}
                    onChange={(e) => setLooseQty(Number(e.target.value) || 0)}
                    className="w-full px-2.5 py-1.5 font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <span className="text-slate-400 block mb-1">Расход/день</span>
                  <input
                    type="number"
                    value={dailyRate}
                    onChange={(e) => setDailyRate(Number(e.target.value) || 0)}
                    className="w-full px-2.5 py-1.5 font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                  />
                </div>
                <div>
                  <span className="text-slate-400 block mb-1">Доставка (дн.)</span>
                  <input
                    type="number"
                    value={leadDays}
                    onChange={(e) => setLeadDays(Number(e.target.value) || 0)}
                    className="w-full px-2.5 py-1.5 font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                  />
                </div>
                <div>
                  <span className="text-slate-400 block mb-1">Страх. (дн.)</span>
                  <input
                    type="number"
                    value={safetyDays}
                    onChange={(e) => setSafetyDays(Number(e.target.value) || 0)}
                    className="w-full px-2.5 py-1.5 font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                  />
                </div>
              </div>
              <div className="flex flex-wrap justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 font-mono">
                <span>Всего: {techResults.totalUnits} ед. (Закупка {techResults.batchCost.toFixed(0)})</span>
                <span className="text-amber-700 dark:text-amber-400 font-semibold">
                  Порог дозаказа: {techResults.reorderPoint} ед.
                </span>
              </div>
            </div>

            {/* Block 3: Fast Currency Converter */}
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="font-semibold text-slate-900 dark:text-slate-100">
                3. Конвертер в текущую валюту ({currency})
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  value={convertAmount}
                  onChange={(e) => setConvertAmount(Number(e.target.value) || 0)}
                  className="w-32 px-2.5 py-1.5 font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                />
                <select
                  value={fromCurr}
                  onChange={(e) => setFromCurr(e.target.value as CurrencyCode)}
                  className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                >
                  {CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code}
                    </option>
                  ))}
                </select>
                <span className="font-mono font-semibold text-blue-600 dark:text-blue-400 ml-auto">
                  = {techResults.targetVal.toFixed(2)} {currency}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
