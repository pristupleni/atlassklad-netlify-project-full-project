import { useState } from 'react';
import { FileText, Plus, Printer, X } from 'lucide-react';
import { CurrencyCode, ExchangeRates, Sklad2Counterparty, Sklad2Document } from '../types';
import { convertToKgs, formatMoney } from '../utils/currency';

interface Sklad2DocumentsProps {
  currency: CurrencyCode;
  rates: ExchangeRates;
  documents: Sklad2Document[];
  counterparties: Sklad2Counterparty[];
  canManage: boolean;
  onAddDocument: (doc: Omit<Sklad2Document, 'id' | 'docNumber'>) => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

const DOC_TYPES: Record<Sklad2Document['type'], string> = {
  invoice: 'Товарная накладная',
  debt_receipt: 'Долговая расписка / Займ',
  purchase_order: 'Заказ поставщику',
  act: 'Акт сверки / списания',
};

export function Sklad2Documents({
  currency,
  rates,
  documents,
  counterparties,
  canManage,
  onAddDocument,
  onNotify,
}: Sklad2DocumentsProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<Sklad2Document | null>(null);

  const [type, setType] = useState<Sklad2Document['type']>('debt_receipt');
  const [title, setTitle] = useState('');
  const [counterpartyName, setCounterpartyName] = useState(counterparties[0]?.name || '');
  const [dateInput, setDateInput] = useState('2026-12-16');
  const [amountInput, setAmountInput] = useState('');
  const [bodyText, setBodyText] = useState('');

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !bodyText.trim()) {
      onNotify('error', 'Заполните заголовок и содержание документа');
      return;
    }
    onAddDocument({
      type,
      title: title.trim(),
      counterpartyName: counterpartyName.trim() || 'Частное лицо',
      date: dateInput.replace(/-/g, '/'),
      amount: Math.round(convertToKgs(Number(amountInput) || 0, currency, rates)),
      bodyText: bodyText.trim(),
    });
    setModalOpen(false);
    setTitle('');
    setAmountInput('');
    setBodyText('');
    onNotify('success', 'Документ оформлен и сохранен в архив');
  };

  return (
    <div className="space-y-5">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <FileText className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Документы: расписки, накладные, заказы и акты
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Оформление сделок в долг, товарных отгрузок и печатные формы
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
            Оформить документ
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {documents.map((doc) => (
          <div
            key={doc.id}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4"
          >
            <div>
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span className="font-mono font-semibold text-blue-600 dark:text-blue-400">
                  {doc.docNumber} · {DOC_TYPES[doc.type]}
                </span>
                <span className="font-mono">{doc.date}</span>
              </div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 mt-1">
                {doc.title}
              </h3>
              <div className="text-xs text-slate-500 mt-0.5">Контрагент: {doc.counterpartyName}</div>
              <p className="mt-3 text-xs text-slate-600 dark:text-slate-300 line-clamp-3 leading-relaxed">
                {doc.bodyText}
              </p>
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <span className="font-mono text-sm font-semibold tabular-nums">
                {formatMoney(doc.amount, currency, rates)}
              </span>
              <button
                type="button"
                onClick={() => setPreviewDoc(doc)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[36px]"
              >
                <Printer className="w-3.5 h-3.5" />
                Открыть / Печать
              </button>
            </div>
          </div>
        ))}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleSave}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl"
          >
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-base font-semibold">Оформление документа</h3>
              <button type="button" onClick={() => setModalOpen(false)} className="p-1 text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">Тип документа</label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value as Sklad2Document['type'])}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                  >
                    {Object.entries(DOC_TYPES).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">Дата (Г/М/Д)</label>
                  <input
                    type="date"
                    value={dateInput}
                    onChange={(e) => setDateInput(e.target.value)}
                    className="w-full px-3 py-2 font-mono text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">Заголовок *</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Напр.: Расписка о передаче товара в долг"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">Контрагент</label>
                  <input
                    type="text"
                    list="doc-cp-list"
                    value={counterpartyName}
                    onChange={(e) => setCounterpartyName(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                  />
                  <datalist id="doc-cp-list">
                    {counterparties.map((c) => (
                      <option key={c.id} value={c.name} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">
                    Сумма ({currency})
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value)}
                    className="w-full px-3 py-2 font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">
                  Текст / Условия документа *
                </label>
                <textarea
                  rows={4}
                  required
                  value={bodyText}
                  onChange={(e) => setBodyText(e.target.value)}
                  placeholder="Перечень товаров, условия отсрочки или обязательства сторон..."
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
              <button type="submit" className="px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white">
                Создать документ
              </button>
            </div>
          </form>
        </div>
      )}

      {previewDoc && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-2xl w-full overflow-hidden shadow-2xl">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between no-print">
              <span className="text-sm font-semibold">{previewDoc.docNumber}</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg bg-blue-600 text-white"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Печать / PDF
                </button>
                <button type="button" onClick={() => setPreviewDoc(null)} className="p-1 text-slate-400">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-8 space-y-6 printable-document">
              <div className="border-b border-slate-300 dark:border-slate-700 pb-4 flex justify-between items-start">
                <div>
                  <div className="text-xs text-slate-500">{DOC_TYPES[previewDoc.type]}</div>
                  <h3 className="text-lg font-bold mt-0.5">
                    {previewDoc.docNumber} — {previewDoc.title}
                  </h3>
                </div>
                <div className="font-mono text-xs text-slate-500">Дата: {previewDoc.date}</div>
              </div>

              <div className="text-sm space-y-2">
                <div>
                  <span className="text-slate-500">Сторона / Контрагент: </span>
                  <span className="font-semibold">{previewDoc.counterpartyName}</span>
                </div>
                <div>
                  <span className="text-slate-500">Сумма обязательства: </span>
                  <span className="font-mono font-bold">
                    {formatMoney(previewDoc.amount, currency, rates)}
                  </span>
                </div>
              </div>

              <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 text-sm whitespace-pre-wrap leading-relaxed">
                {previewDoc.bodyText}
              </div>

              <div className="grid grid-cols-2 gap-8 pt-8 text-xs text-slate-500">
                <div className="border-t border-slate-300 dark:border-slate-700 pt-2">
                  Выдал / Оформил: ___________________
                </div>
                <div className="border-t border-slate-300 dark:border-slate-700 pt-2">
                  Получил / Согласен: ___________________
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
