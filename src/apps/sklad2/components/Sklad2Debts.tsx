import { useMemo, useState } from 'react';
import { Check, Plus, Send, X } from 'lucide-react';
import { CurrencyCode, DebtRecord, ExchangeRates, Sklad2Counterparty } from '../types';
import { convertToKgs, formatMoney } from '../utils/currency';
import { buildTelegramShareUrl, buildWhatsAppUrl, formatYmdSlash } from '../utils/qrAndSync';

interface Sklad2DebtsProps {
  currency: CurrencyCode;
  rates: ExchangeRates;
  debts: DebtRecord[];
  counterparties: Sklad2Counterparty[];
  canManage: boolean;
  onAddDebt: (debt: Omit<DebtRecord, 'id'>) => void;
  onPayDebt: (debtId: string, payKgs: number) => void;
  onCreateDebtDocument: (debt: DebtRecord) => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

export function Sklad2Debts({
  currency,
  rates,
  debts,
  counterparties,
  canManage,
  onAddDebt,
  onPayDebt,
  onCreateDebtDocument,
  onNotify,
}: Sklad2DebtsProps) {
  const [filterDir, setFilterDir] = useState<'all' | 'owed_to_me' | 'i_owe'>('all');
  const [modalOpen, setModalOpen] = useState(false);

  const [direction, setDirection] = useState<'owed_to_me' | 'i_owe'>('owed_to_me');
  const [personName, setPersonName] = useState('');
  const [whatOwed, setWhatOwed] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [exactDateInput, setExactDateInput] = useState('2026-12-16');
  const [dueDateInput, setDueDateInput] = useState('2026-12-30');
  const [notes, setNotes] = useState('');

  const totals = useMemo(() => {
    const owedToMe = debts
      .filter((d) => d.direction === 'owed_to_me' && d.status !== 'settled')
      .reduce((s, d) => s + Math.max(0, d.amount - d.paidAmount), 0);
    const iOwe = debts
      .filter((d) => d.direction === 'i_owe' && d.status !== 'settled')
      .reduce((s, d) => s + Math.max(0, d.amount - d.paidAmount), 0);
    return { owedToMe, iOwe, balance: owedToMe - iOwe };
  }, [debts]);

  const filtered = useMemo(
    () => debts.filter((d) => filterDir === 'all' || d.direction === filterDir),
    [debts, filterDir]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(amountInput);
    if (!personName.trim() || !whatOwed.trim() || !num || num <= 0) {
      onNotify('error', 'Заполните имя/компанию, за что долг и сумму');
      return;
    }
    const matchedCp = counterparties.find(
      (c) => c.name.toLowerCase() === personName.trim().toLowerCase()
    );
    onAddDebt({
      direction,
      personName: personName.trim(),
      counterpartyId: matchedCp?.id,
      whatOwed: whatOwed.trim(),
      amount: Math.round(convertToKgs(num, currency, rates)),
      paidAmount: 0,
      exactDate: exactDateInput.replace(/-/g, '/'),
      dueDate: dueDateInput.replace(/-/g, '/'),
      status: 'active',
      notes: notes.trim(),
    });
    setModalOpen(false);
    setPersonName('');
    setWhatOwed('');
    setAmountInput('');
    setNotes('');
    onNotify('success', 'Запись о долге добавлена с точной датой Г/М/Д');
  };

  return (
    <div className="space-y-5">
      {/* Debt KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Кто мне должен (Дебиторка)
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
            {formatMoney(totals.owedToMe, currency, rates)}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Кому я должен (Кредиторка)
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-red-600 dark:text-red-400 tabular-nums">
            {formatMoney(totals.iOwe, currency, rates)}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Чистый долговой баланс
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
            {totals.balance >= 0 ? '+' : ''}
            {formatMoney(totals.balance, currency, rates)}
          </div>
        </div>
      </section>

      {/* Filter & Add */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
          {(
            [
              ['all', `Все (${debts.length})`],
              ['owed_to_me', 'Кто мне должен'],
              ['i_owe', 'Кому я должен'],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setFilterDir(k)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap min-h-[36px] ${
                filterDir === k
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {canManage && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 min-h-[40px]"
          >
            <Plus className="w-4 h-4" />
            Записать долг
          </button>
        )}
      </div>

      {/* Debt List */}
      <div className="space-y-3">
        {filtered.map((d) => {
          const remaining = Math.max(0, d.amount - d.paidAmount);
          const partner = counterparties.find((c) => c.id === d.counterpartyId);
          const reminderText = `Здравствуйте, ${d.personName}! Напоминание по долгу от ${d.exactDate}: ${d.whatOwed}. Остаток к оплате: ${formatMoney(remaining, currency, rates)} (срок до ${d.dueDate}).`;

          return (
            <div
              key={d.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
            >
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span
                    className={`font-semibold ${
                      d.direction === 'owed_to_me'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-red-600 dark:text-red-400'
                    }`}
                  >
                    {d.direction === 'owed_to_me' ? 'Мне должны' : 'Я должен'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-slate-500 dark:text-slate-400">
                    Дата (Г/М/Д): {d.exactDate}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-slate-500 dark:text-slate-400">
                    Срок: {d.dueDate}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span
                    className={`font-medium ${
                      d.status === 'settled'
                        ? 'text-slate-400'
                        : d.status === 'overdue'
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-blue-600 dark:text-blue-400'
                    }`}
                  >
                    {d.status === 'settled'
                      ? 'Погашен'
                      : d.status === 'overdue'
                        ? 'Просрочен'
                        : 'Активен'}
                  </span>
                </div>

                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  {d.personName}
                </h3>
                <p className="text-sm text-slate-700 dark:text-slate-300">
                  Что должны: <span className="font-medium">{d.whatOwed}</span>
                </p>
                {d.notes && <p className="text-xs text-slate-400">{d.notes}</p>}
              </div>

              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <div className="text-right font-mono tabular-nums mr-2">
                  <div className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                    {formatMoney(remaining, currency, rates)}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Всего: {formatMoney(d.amount, currency, rates)} · Оплачено:{' '}
                    {formatMoney(d.paidAmount, currency, rates)}
                  </div>
                </div>

                {d.status !== 'settled' && canManage && (
                  <button
                    type="button"
                    onClick={() => {
                      onPayDebt(d.id, remaining);
                      onNotify('success', `Долг (${d.personName}) отмечен как погашенный`);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 min-h-[40px]"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Погасить
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onCreateDebtDocument(d)}
                  className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[40px]"
                >
                  Расписка
                </button>

                <a
                  href={buildWhatsAppUrl(reminderText, partner?.whatsapp || partner?.phone)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[40px]"
                >
                  <Send className="w-3.5 h-3.5" />
                  WhatsApp
                </a>

                <a
                  href={buildTelegramShareUrl(reminderText, partner?.telegram)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[40px]"
                >
                  <Send className="w-3.5 h-3.5" />
                  Telegram
                </a>
              </div>
            </div>
          );
        })}
      </div>

      {/* Add Debt Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmit}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl"
          >
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-base font-semibold">Новая запись о долге</h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setDirection('owed_to_me')}
                  className={`py-2.5 text-xs font-medium rounded-lg border ${
                    direction === 'owed_to_me'
                      ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                      : 'border-slate-200 dark:border-slate-700'
                  }`}
                >
                  Кто мне должен
                </button>
                <button
                  type="button"
                  onClick={() => setDirection('i_owe')}
                  className={`py-2.5 text-xs font-medium rounded-lg border ${
                    direction === 'i_owe'
                      ? 'border-red-600 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
                      : 'border-slate-200 dark:border-slate-700'
                  }`}
                >
                  Кому я должен
                </button>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Кто / Кому *
                </label>
                <input
                  type="text"
                  list="cp-names"
                  required
                  value={personName}
                  onChange={(e) => setPersonName(e.target.value)}
                  placeholder="Имя или организация"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                />
                <datalist id="cp-names">
                  {counterparties.map((c) => (
                    <option key={c.id} value={c.name} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Что именно должны (товар, накладная, сумма) *
                </label>
                <input
                  type="text"
                  required
                  value={whatOwed}
                  onChange={(e) => setWhatOwed(e.target.value)}
                  placeholder="Например: Кабель 200м и 4 автомата"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Сумма ({currency}) *
                  </label>
                  <input
                    type="number"
                    min={1}
                    step="any"
                    required
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value)}
                    className="w-full px-3 py-2 font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Точная дата (Г/М/Д)
                  </label>
                  <input
                    type="date"
                    value={exactDateInput}
                    onChange={(e) => setExactDateInput(e.target.value)}
                    className="w-full px-2.5 py-2 font-mono text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Срок возврата
                  </label>
                  <input
                    type="date"
                    value={dueDateInput}
                    onChange={(e) => setDueDateInput(e.target.value)}
                    className="w-full px-2.5 py-2 font-mono text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Примечание
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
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
                Сохранить ({formatYmdSlash(exactDateInput)})
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
