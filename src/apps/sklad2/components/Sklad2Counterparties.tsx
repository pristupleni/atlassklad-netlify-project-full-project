import { useMemo, useState } from 'react';
import { MessageSquare, Plus, Search, X } from 'lucide-react';
import { CurrencyCode, ExchangeRates, Sklad2Counterparty, Sklad2Sale } from '../types';
import { formatMoney } from '../utils/currency';

interface Sklad2CounterpartiesProps {
  currency: CurrencyCode;
  rates: ExchangeRates;
  counterparties: Sklad2Counterparty[];
  sales: Sklad2Sale[];
  onSaveCounterparty: (cp: Omit<Sklad2Counterparty, 'id'> & { id?: string }) => void;
  onOpenChat: () => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

export function Sklad2Counterparties({
  currency,
  rates,
  counterparties,
  sales,
  onSaveCounterparty,
  onOpenChat,
  onNotify,
}: Sklad2CounterpartiesProps) {
  const [roleTab, setRoleTab] = useState<'all' | 'buyer' | 'seller'>('all');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);

  const [name, setName] = useState('');
  const [role, setRole] = useState<Sklad2Counterparty['role']>('buyer');
  const [phone, setPhone] = useState('');
  const [telegram, setTelegram] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [inn, setInn] = useState('');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return counterparties.filter((c) => {
      if (roleTab === 'buyer' && c.role === 'seller') return false;
      if (roleTab === 'seller' && c.role === 'buyer') return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.inn.toLowerCase().includes(q)
      );
    });
  }, [counterparties, roleTab, search]);

  const handleImportDeviceContacts = async () => {
    try {
      const nav = navigator as unknown as {
        contacts?: { select: (props: string[], opts?: { multiple?: boolean }) => Promise<{ name?: string[]; tel?: string[] }[]> };
      };
      if (!nav.contacts?.select) {
        onNotify('error', 'Системная книга контактов доступна в мобильных браузерах Chrome/Android');
        return;
      }
      const picked = await nav.contacts.select(['name', 'tel'], { multiple: true });
      if (picked.length > 0) {
        for (const c of picked) {
          onSaveCounterparty({
            name: c.name?.[0] || 'Новый контакт',
            role: 'buyer',
            phone: c.tel?.[0] || '—',
            telegram: '',
            whatsapp: c.tel?.[0] || '',
            email: '—',
            inn: '—',
            address: '—',
            notes: 'Импортировано из контактов телефона',
          });
        }
        onNotify('success', `Импортировано контактов: ${picked.length}`);
      }
    } catch {
      onNotify('error', 'Импорт отменен или не поддерживается на этом устройстве');
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      onNotify('error', 'Укажите имя или название компании');
      return;
    }
    onSaveCounterparty({
      name: name.trim(),
      role,
      phone: phone.trim() || '—',
      telegram: telegram.trim(),
      whatsapp: whatsapp.trim() || phone.trim(),
      email: '—',
      inn: inn.trim() || '—',
      address: address.trim() || '—',
      notes: notes.trim(),
    });
    setModalOpen(false);
    setName('');
    setPhone('');
    setTelegram('');
    setWhatsapp('');
    setInn('');
    setAddress('');
    setNotes('');
    onNotify('success', 'Контрагент сохранен');
  };

  return (
    <div className="space-y-5">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            {(
              [
                ['all', 'Все'],
                ['buyer', 'Покупатели'],
                ['seller', 'Поставщики (продавцы)'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setRoleTab(k)}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md min-h-[36px] ${
                  roleTab === k
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Имя, телефон, ИНН..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleImportDeviceContacts}
            className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[40px]"
          >
            Из контактов телефона
          </button>
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 min-h-[40px]"
          >
            <Plus className="w-4 h-4" />
            Добавить
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map((cp) => {
          const clientSales = sales
            .filter((s) => s.clientId === cp.id && s.status === 'completed')
            .reduce((sum, s) => sum + s.totalAmount, 0);

          return (
            <div
              key={cp.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-xs font-medium text-blue-600 dark:text-blue-400">
                      {cp.role === 'buyer'
                        ? 'Покупатель'
                        : cp.role === 'seller'
                          ? 'Поставщик (продавец)'
                          : 'Покупатель и поставщик'}
                    </span>
                    <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                      {cp.name}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenChat}
                    className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                    title="Открыть чат"
                  >
                    <MessageSquare className="w-4 h-4" />
                  </button>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <span className="text-slate-400 block">Телефон</span>
                    <span className="font-mono text-slate-800 dark:text-slate-200">{cp.phone}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Telegram</span>
                    <span className="font-mono text-slate-800 dark:text-slate-200">
                      {cp.telegram || '—'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">ИНН</span>
                    <span className="font-mono text-slate-800 dark:text-slate-200">{cp.inn}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Адрес</span>
                    <span className="text-slate-700 dark:text-slate-300 truncate block">
                      {cp.address}
                    </span>
                  </div>
                </div>
                {cp.notes && <p className="mt-2.5 text-xs text-slate-400">{cp.notes}</p>}
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                <span className="text-slate-400">Оборот по продажам:</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                  {formatMoney(clientSales, currency, rates)}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleSave}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl"
          >
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-base font-semibold">Новый покупатель или поставщик</h3>
              <button type="button" onClick={() => setModalOpen(false)} className="p-1 text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-500 mb-1">Название / ФИО *</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">Роль</label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as Sklad2Counterparty['role'])}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                >
                  <option value="buyer">Покупатель</option>
                  <option value="seller">Поставщик (продавец)</option>
                  <option value="both">Покупатель и поставщик</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">Телефон</label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+996 ..."
                  className="w-full px-3 py-2 font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">Telegram</label>
                <input
                  type="text"
                  value={telegram}
                  onChange={(e) => setTelegram(e.target.value)}
                  placeholder="@username"
                  className="w-full px-3 py-2 font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">WhatsApp</label>
                <input
                  type="text"
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  placeholder="+996..."
                  className="w-full px-3 py-2 font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">ИНН</label>
                <input
                  type="text"
                  value={inn}
                  onChange={(e) => setInn(e.target.value)}
                  className="w-full px-3 py-2 font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">Адрес</label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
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
                className="px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white"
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
