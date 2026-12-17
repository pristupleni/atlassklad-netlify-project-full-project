import { useRef, useState } from 'react';
import {
  Copy,
  Download,
  FolderArchive,
  Globe,
  RefreshCw,
  RotateCcw,
  Shield,
  Smartphone,
  Upload,
} from 'lucide-react';
import {
  downloadAppFolderZip,
  downloadFlutterProjectZip,
  downloadFullNetlifyProjectZip,
} from '../../../utils/zipExport';
import {
  CurrencyCode,
  ExchangeRates,
  RolePermissions,
  Sklad2State,
  SubscriptionPlan,
  UserRole,
} from '../types';
import { CURRENCIES } from '../utils/currency';
import { downloadTextFile } from '../utils/qrAndSync';
import { QrCodeSvg } from './QrCodeSvg';

interface Sklad2RolesSyncProps {
  state: Sklad2State;
  onSetRole: (role: UserRole) => void;
  onSetPlan: (plan: SubscriptionPlan) => void;
  onUpdateRolePerm: (role: UserRole, patch: Partial<RolePermissions>) => void;
  onUpdateRates: (rates: ExchangeRates) => void;
  onImportSnapshot: (jsonText: string) => { ok: boolean; error?: string };
  onResetAll: () => void;
  onOpenPermissionsModal: () => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

export function Sklad2RolesSync({
  state,
  onSetRole,
  onSetPlan,
  onUpdateRolePerm,
  onUpdateRates,
  onImportSnapshot,
  onResetAll,
  onOpenPermissionsModal,
  onNotify,
}: Sklad2RolesSyncProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [syncCodeInput, setSyncCodeInput] = useState('');
  const [localRates, setLocalRates] = useState<ExchangeRates>(state.rates);

  const canManageRoles = state.rolePermissions[state.activeRole].canManageRoles;

  const exportSnapshotJson = () => {
    downloadTextFile(
      `atlassklad_backup_${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(state, null, 2),
      'application/json'
    );
    onNotify('success', 'Полная база данных сохранена в JSON-файл');
  };

  const exportClientsCsv = () => {
    const headers = ['Название', 'Роль', 'Телефон', 'Telegram', 'ИНН'];
    const rows = state.counterparties.map((c) => [c.name, c.role, c.phone, c.telegram, c.inn]);
    const csv =
      '\uFEFF' +
      [headers.join(';'), ...rows.map((r) => r.map((x) => `"${String(x).replace(/"/g, '""')}"`).join(';'))].join(
        '\r\n'
      );
    downloadTextFile(`kontragenty_${new Date().toISOString().slice(0, 10)}.csv`, csv, 'text/csv;charset=utf-8');
    onNotify('success', 'База клиентов и поставщиков выгружена в CSV');
  };

  const handleCopySyncCode = async () => {
    try {
      const json = JSON.stringify(state);
      const b64 = btoa(unescape(encodeURIComponent(json)));
      await navigator.clipboard.writeText(b64);
      onNotify('success', 'Код синхронизации скопирован (вставьте на другом устройстве)');
    } catch {
      onNotify('error', 'Не удалось сформировать код синхронизации');
    }
  };

  const handleApplySyncCode = () => {
    try {
      const json = decodeURIComponent(escape(atob(syncCodeInput.trim())));
      const res = onImportSnapshot(json);
      if (res.ok) {
        setSyncCodeInput('');
        onNotify('success', 'Данные успешно синхронизированы с другого устройства');
      } else {
        onNotify('error', res.error || 'Ошибка синхронизации');
      }
    } catch {
      onNotify('error', 'Некорректный код синхронизации');
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const res = onImportSnapshot(String(reader.result || ''));
      if (res.ok) onNotify('success', 'База восстановлена из файла');
      else onNotify('error', res.error || 'Ошибка чтения файла');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-6">
      {/* Roles & Access Control */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Роли и права доступа сотрудников
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Переключите активный профиль для проверки ограничений или настройте права ролей
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenPermissionsModal}
            className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Разрешения (Контакты / QR-камера)
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {(Object.keys(state.rolePermissions) as UserRole[]).map((roleKey) => {
            const rp = state.rolePermissions[roleKey];
            const active = state.activeRole === roleKey;
            return (
              <div
                key={roleKey}
                className={`p-4 rounded-xl border transition-colors ${
                  active
                    ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/30'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {rp.label}
                  </span>
                  <button
                    type="button"
                    onClick={() => onSetRole(roleKey)}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded-md ${
                      active
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {active ? 'Активна' : 'Выбрать'}
                  </button>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
                  {rp.description}
                </p>

                <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5 text-[11px]">
                  {(
                    [
                      ['canEditProducts', 'Товары и QR'],
                      ['canSell', 'Продажи'],
                      ['canManageDebts', 'Долги'],
                      ['canManageGoals', 'Цели и копилки'],
                      ['canExportSync', 'Экспорт / Синхр.'],
                    ] as const
                  ).map(([permKey, label]) => (
                    <label key={permKey} className="flex items-center justify-between cursor-pointer">
                      <span className="text-slate-600 dark:text-slate-300">{label}</span>
                      <input
                        type="checkbox"
                        disabled={!canManageRoles || roleKey === 'owner'}
                        checked={rp[permKey]}
                        onChange={(e) =>
                          onUpdateRolePerm(roleKey, { [permKey]: e.target.checked })
                        }
                        className="rounded border-slate-300 text-blue-600"
                      />
                    </label>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Subscription Plan & Paid Privileges */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Тариф и платные привилегии (подписка PRO)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Вкладки «Чаты», «Цели и копилки» и «Документы» доступны только по активной подписке PRO
            </p>
          </div>
          <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-950 text-xs">
            <button
              type="button"
              onClick={() => {
                onSetPlan('free');
                onNotify('success', 'Включен базовый тариф: Чаты, Копилка и Документы заблокированы');
              }}
              className={`px-3 py-1.5 rounded-md font-medium ${
                state.subscriptionPlan === 'free'
                  ? 'bg-slate-900 text-white dark:bg-slate-700'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Базовый
            </button>
            <button
              type="button"
              onClick={() => {
                onSetPlan('pro');
                onNotify('success', 'Подписка PRO активна: открыты Чаты, Копилка и Документы');
              }}
              className={`px-3 py-1.5 rounded-md font-medium ${
                state.subscriptionPlan !== 'free'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              PRO Подписка
            </button>
          </div>
        </div>
      </section>

      {/* Currency Rates */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Курсы валют (стоимость 1 единицы в KGS)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Все суммы в приложении пересчитываются автоматически при смене валюты
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              onUpdateRates(localRates);
              onNotify('success', 'Курсы валют обновлены во всех модулях');
            }}
            className="px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700"
          >
            Применить курсы
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          {CURRENCIES.filter((c) => c.code !== 'KGS').map((c) => (
            <div key={c.code} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
              <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">
                1 {c.code} ({c.symbol}) = KGS
              </label>
              <input
                type="number"
                step="0.0001"
                min="0.0001"
                value={localRates[c.code as CurrencyCode]}
                onChange={(e) =>
                  setLocalRates((prev) => ({
                    ...prev,
                    [c.code]: Math.max(0.0001, Number(e.target.value) || 0.0001),
                  }))
                }
                className="w-full px-2.5 py-1.5 font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded"
              />
            </div>
          ))}
        </div>
      </section>

      {/* Sync, Export & Source Folders Download */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <RefreshCw className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Синхронизация и сохранность данных клиентов
            </h2>
          </div>

          <div className="flex flex-wrap gap-2">
            <input
              ref={fileRef}
              type="file"
              accept=".json,application/json"
              onChange={handleFileUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={exportSnapshotJson}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg bg-slate-900 dark:bg-blue-600 text-white min-h-[40px]"
            >
              <Download className="w-3.5 h-3.5" />
              Скачать бэкап (JSON)
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 min-h-[40px]"
            >
              <Upload className="w-3.5 h-3.5" />
              Загрузить бэкап
            </button>
            <button
              type="button"
              onClick={exportClientsCsv}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 min-h-[40px]"
            >
              <Download className="w-3.5 h-3.5" />
              Клиенты CSV (Excel)
            </button>
            <button
              type="button"
              onClick={handleCopySyncCode}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 min-h-[40px]"
            >
              <Copy className="w-3.5 h-3.5" />
              Скопировать код синхронизации
            </button>
          </div>

          <div className="pt-2 space-y-2">
            <label className="block text-xs font-medium text-slate-500">
              Восстановить данные по коду синхронизации с другого устройства:
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={syncCodeInput}
                onChange={(e) => setSyncCodeInput(e.target.value)}
                placeholder="Вставьте скопированный код синхронизации..."
                className="flex-1 px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
              />
              <button
                type="button"
                onClick={handleApplySyncCode}
                className="px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white"
              >
                Синхронизировать
              </button>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  downloadAppFolderZip('app1');
                  onNotify('success', 'Папка файлов Приложения 1 (ТехСклад) скачана в ZIP');
                }}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300"
              >
                <FolderArchive className="w-4 h-4" />
                Скачать папку Приложения 1 (ТехСклад)
              </button>
              <button
                type="button"
                onClick={() => {
                  downloadAppFolderZip('app2');
                  onNotify('success', 'Папка файлов Приложения 2 (АтласСклад) скачана в ZIP');
                }}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700"
              >
                <FolderArchive className="w-4 h-4" />
                Скачать папку Приложения 2 (АтласСклад)
              </button>
              <button
                type="button"
                onClick={async () => {
                  await downloadFullNetlifyProjectZip();
                  onNotify('success', 'Полный проект для Netlify (с netlify.toml и package.json) скачан');
                }}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 min-h-[40px]"
              >
                <Globe className="w-4 h-4" />
                Полный проект для Netlify (ZIP)
              </button>
              <button
                type="button"
                onClick={() => {
                  downloadFlutterProjectZip();
                  onNotify('success', 'Flutter-проект для сборки APK скачан');
                }}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 min-h-[40px]"
              >
                <Smartphone className="w-4 h-4" />
                Скачать Flutter-проект (APK)
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                onResetAll();
                onNotify('success', 'Демо-данные восстановлены');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs text-red-600 hover:underline"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Сбросить данные
            </button>
          </div>
        </div>

        {/* App QR Code & Flutter APK Card */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col items-center justify-center text-center space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            QR-код для телефона и Flutter-сборка APK
          </h3>
          <QrCodeSvg
            value={typeof window !== 'undefined' ? window.location.origin : 'https://atlassklad.app'}
            size={156}
            label="АтласСклад PWA"
          />
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs leading-relaxed">
            Установите приложение на телефон прямо из браузера (PWA офлайн), либо скачайте готовый
            Flutter-проект слева — внутри есть GitHub Actions workflow для автоматической сборки APK.
          </p>
        </div>
      </section>
    </div>
  );
}
