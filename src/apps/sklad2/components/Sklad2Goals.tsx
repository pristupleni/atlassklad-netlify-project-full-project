import { useState } from 'react';
import { Minus, Plus, Target, X } from 'lucide-react';
import { CurrencyCode, ExchangeRates, FinancialGoal } from '../types';
import { convertToKgs, formatMoney } from '../utils/currency';

interface Sklad2GoalsProps {
  currency: CurrencyCode;
  rates: ExchangeRates;
  goals: FinancialGoal[];
  canManage: boolean;
  onAddGoal: (goal: Omit<FinancialGoal, 'id' | 'history'>) => void;
  onUpdateGoal: (goalId: string, deltaKgs: number, note: string) => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

export function Sklad2Goals({
  currency,
  rates,
  goals,
  canManage,
  onAddGoal,
  onUpdateGoal,
  onNotify,
}: Sklad2GoalsProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<FinancialGoal['category']>('Закупка');
  const [targetInput, setTargetInput] = useState('');
  const [initialInput, setInitialInput] = useState('0');
  const [deadline, setDeadline] = useState('2027-03-01');

  const [deltaInputs, setDeltaInputs] = useState<Record<string, string>>({});

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const targetNum = Number(targetInput);
    if (!title.trim() || !targetNum || targetNum <= 0) {
      onNotify('error', 'Укажите название цели и целевую сумму');
      return;
    }
    onAddGoal({
      title: title.trim(),
      category,
      targetAmount: Math.round(convertToKgs(targetNum, currency, rates)),
      currentAmount: Math.round(convertToKgs(Number(initialInput) || 0, currency, rates)),
      deadline: deadline.replace(/-/g, '/'),
    });
    setModalOpen(false);
    setTitle('');
    setTargetInput('');
    onNotify('success', 'Новая копилка / цель создана');
  };

  const applyDelta = (goalId: string, sign: 1 | -1) => {
    const val = Number(deltaInputs[goalId]);
    if (!val || val <= 0) {
      onNotify('error', 'Введите сумму операции');
      return;
    }
    const kgs = Math.round(convertToKgs(val, currency, rates)) * sign;
    onUpdateGoal(goalId, kgs, sign > 0 ? 'Пополнение копилки' : 'Расход из копилки');
    setDeltaInputs((p) => ({ ...p, [goalId]: '' }));
    onNotify('success', sign > 0 ? 'Копилка пополнена' : 'Средства сняты с копилки');
  };

  return (
    <div className="space-y-5">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Target className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Финансовые цели и копилки бизнеса
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Накопления на закупку партий, технику и резервы в валюте {currency}
            </p>
          </div>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 min-h-[40px]"
          >
            <Plus className="w-4 h-4" />
            Создать цель / копилку
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {goals.map((g) => {
          const pct = Math.min(100, Math.round((g.currentAmount / Math.max(1, g.targetAmount)) * 100));
          const left = Math.max(0, g.targetAmount - g.currentAmount);

          return (
            <div
              key={g.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-blue-600 dark:text-blue-400 font-medium">{g.category}</span>
                  <span className="font-mono text-slate-400">До {g.deadline}</span>
                </div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  {g.title}
                </h3>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs font-mono tabular-nums">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {formatMoney(g.currentAmount, currency, rates)}
                    </span>
                    <span className="text-slate-400">
                      {pct}% · Цель {formatMoney(g.targetAmount, currency, rates)}
                    </span>
                  </div>
                  <div className="h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-600 dark:bg-emerald-500 rounded-full transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="text-[11px] text-slate-500 font-mono">
                    {left === 0
                      ? 'Цель достигнута!'
                      : `Осталось накопить: ${formatMoney(left, currency, rates)}`}
                  </div>
                </div>
              </div>

              {canManage && (
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                  <div className="flex gap-2">
                    <input
                      type="number"
                      min={1}
                      step="any"
                      value={deltaInputs[g.id] || ''}
                      onChange={(e) => setDeltaInputs((p) => ({ ...p, [g.id]: e.target.value }))}
                      placeholder={`Сумма (${currency})`}
                      className="flex-1 px-2.5 py-1.5 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={() => applyDelta(g.id, 1)}
                      className="p-2 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 min-w-[38px] flex items-center justify-center"
                      title="Пополнить"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => applyDelta(g.id, -1)}
                      className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 min-w-[38px] flex items-center justify-center"
                      title="Снять"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {g.history.length > 0 && (
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1 text-[11px]">
                  {g.history.slice(0, 3).map((h) => (
                    <div key={h.id} className="flex justify-between text-slate-500 font-mono">
                      <span>{h.date} · {h.note}</span>
                      <span className={h.delta >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600'}>
                        {h.delta >= 0 ? '+' : ''}
                        {formatMoney(h.delta, currency, rates)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreate}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full overflow-hidden shadow-2xl"
          >
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-base font-semibold">Новая финансовая цель</h3>
              <button type="button" onClick={() => setModalOpen(false)} className="p-1 text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-4 text-sm">
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">Название цели *</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">Категория</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as FinancialGoal['category'])}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                  >
                    <option value="Закупка">Закупка</option>
                    <option value="Оборудование">Оборудование</option>
                    <option value="Резерв">Резерв</option>
                    <option value="Расширение">Расширение</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">Срок</label>
                  <input
                    type="date"
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                    className="w-full px-2.5 py-2 font-mono text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">
                    Целевая сумма ({currency}) *
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={targetInput}
                    onChange={(e) => setTargetInput(e.target.value)}
                    className="w-full px-3 py-2 font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">
                    Уже отложено ({currency})
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={initialInput}
                    onChange={(e) => setInitialInput(e.target.value)}
                    className="w-full px-3 py-2 font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                  />
                </div>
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
                className="px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white"
              >
                Создать
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
