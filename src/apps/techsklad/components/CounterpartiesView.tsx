import { useMemo, useState } from 'react';
import { Edit3, Plus, Search, X } from 'lucide-react';
import { Counterparty, CounterpartyType, SaleOrder, StockMovement } from '../types/inventory';
import { formatCurrency } from '../utils/formatters';

interface CounterpartiesViewProps {
  counterparties: Counterparty[];
  sales: SaleOrder[];
  movements: StockMovement[];
  onUpsertCounterparty: (cp: Omit<Counterparty, 'id'> & { id?: string }) => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

const TYPE_LABELS: Record<CounterpartyType, string> = {
  supplier: 'Поставщик',
  client: 'Покупатель',
  both: 'Поставщик и покупатель',
};

export function CounterpartiesView({
  counterparties,
  sales,
  movements,
  onUpsertCounterparty,
  onNotify,
}: CounterpartiesViewProps) {
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState<'all' | CounterpartyType>('all');
  const [editing, setEditing] = useState<Partial<Counterparty> | null>(null);

  const enriched = useMemo(() => {
    return counterparties.map((cp) => {
      const salesSum = sales
        .filter((s) => s.clientId === cp.id && s.status !== 'returned')
        .reduce((sum, s) => sum + s.totalAmount, 0);
      const supplySum = movements
        .filter((m) => m.type === 'receipt' && m.counterpartyName === cp.name)
        .reduce((sum, m) => sum + Math.abs(m.qtyDelta) * m.unitCost, 0);
      return { ...cp, salesSum, supplySum };
    });
  }, [counterparties, sales, movements]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enriched.filter((c) => {
      if (filterType !== 'all' && c.type !== filterType) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.inn.toLowerCase().includes(q) ||
        c.contactPerson.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q)
      );
    });
  }, [enriched, search, filterType]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !editing.name?.trim()) {
      onNotify('error', 'Укажите наименование контрагента');
      return;
    }
    onUpsertCounterparty({
      id: editing.id,
      name: editing.name.trim(),
      type: (editing.type as CounterpartyType) || 'client',
      inn: (editing.inn || '—').trim(),
      phone: (editing.phone || '—').trim(),
      email: (editing.email || '—').trim(),
      contactPerson: (editing.contactPerson || '—').trim(),
      address: (editing.address || '—').trim(),
      notes: (editing.notes || '').trim(),
    });
    onNotify('success', editing.id ? 'Данные контрагента обновлены' : 'Контрагент добавлен');
    setEditing(null);
  };

  return (
    <div className="space-y-5">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Поиск по названию, ИНН, контакту..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            {(
              [
                ['all', 'Все'],
                ['supplier', 'Поставщики'],
                ['client', 'Покупатели'],
                ['both', 'Партнеры'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setFilterType(k)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  filterType === k
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() =>
            setEditing({
              name: '',
              type: 'client',
              inn: '',
              phone: '',
              email: '',
              contactPerson: '',
              address: '',
              notes: '',
            })
          }
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          Добавить контрагента
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map((cp) => (
          <div
            key={cp.id}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 flex flex-col justify-between gap-4"
          >
            <div>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-medium text-blue-600 dark:text-blue-400">
                    {TYPE_LABELS[cp.type]}
                  </div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                    {cp.name}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setEditing(cp)}
                  className="p-1.5 rounded-md text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
                  title="Редактировать"
                >
                  <Edit3 className="w-4 h-4" />
                </button>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-y-2 gap-x-4 text-xs">
                <div>
                  <span className="text-slate-400 block">ИНН</span>
                  <span className="font-mono text-slate-800 dark:text-slate-200">{cp.inn}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Контактное лицо</span>
                  <span className="text-slate-800 dark:text-slate-200 truncate block">
                    {cp.contactPerson}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">Телефон</span>
                  <span className="font-mono text-slate-800 dark:text-slate-200">{cp.phone}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Email</span>
                  <span className="text-slate-800 dark:text-slate-200 truncate block">
                    {cp.email}
                  </span>
                </div>
              </div>

              {cp.notes && (
                <p className="mt-3 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  {cp.notes}
                </p>
              )}
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
              <div>
                <span className="text-slate-400">Отгрузки: </span>
                <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                  {formatCurrency(cp.salesSum)}
                </span>
              </div>
              <div>
                <span className="text-slate-400">Поставки: </span>
                <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                  {formatCurrency(cp.supplySum)}
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[1px] flex items-center justify-center p-4">
          <form
            onSubmit={handleSave}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-lg w-full shadow-xl overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {editing.id ? 'Редактировать контрагента' : 'Новый контрагент'}
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Наименование организации / ИП *
                </label>
                <input
                  type="text"
                  required
                  value={editing.name || ''}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Тип
                </label>
                <select
                  value={editing.type || 'client'}
                  onChange={(e) =>
                    setEditing({ ...editing, type: e.target.value as CounterpartyType })
                  }
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                >
                  <option value="client">Покупатель</option>
                  <option value="supplier">Поставщик</option>
                  <option value="both">Поставщик и покупатель</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  ИНН
                </label>
                <input
                  type="text"
                  value={editing.inn || ''}
                  onChange={(e) => setEditing({ ...editing, inn: e.target.value })}
                  className="w-full px-3 py-2 font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Телефон
                </label>
                <input
                  type="text"
                  value={editing.phone || ''}
                  onChange={(e) => setEditing({ ...editing, phone: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Email
                </label>
                <input
                  type="email"
                  value={editing.email || ''}
                  onChange={(e) => setEditing({ ...editing, email: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Контактное лицо
                </label>
                <input
                  type="text"
                  value={editing.contactPerson || ''}
                  onChange={(e) => setEditing({ ...editing, contactPerson: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Условия работы и примечания
                </label>
                <textarea
                  rows={2}
                  value={editing.notes || ''}
                  onChange={(e) => setEditing({ ...editing, notes: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2 bg-slate-50 dark:bg-slate-950/60">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
              >
                Отмена
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700"
              >
                Сохранить
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
