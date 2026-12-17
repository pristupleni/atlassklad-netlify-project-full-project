import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  Boxes,
  Calculator,
  Database,
  Download,
  FileText,
  FolderArchive,
  History,
  LayoutDashboard,
  Lock,
  Menu,
  MessageSquare,
  Moon,
  QrCode,
  Shield,
  ShoppingBag,
  ShoppingCart,
  Sun,
  Target,
  Users,
  Wallet,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { downloadAppFolderZip } from '../../utils/zipExport';
import { OnboardingPermissionsModal } from './components/OnboardingPermissionsModal';
import { Sklad2AutoOrder } from './components/Sklad2AutoOrder';
import { Sklad2CalculatorModal } from './components/Sklad2CalculatorModal';
import { Sklad2Chats } from './components/Sklad2Chats';
import { Sklad2Counterparties } from './components/Sklad2Counterparties';
import { Sklad2Debts } from './components/Sklad2Debts';
import { Sklad2Documents } from './components/Sklad2Documents';
import { Sklad2Goals } from './components/Sklad2Goals';
import { Sklad2Inventory } from './components/Sklad2Inventory';
import { Sklad2Overview } from './components/Sklad2Overview';
import { Sklad2Reports } from './components/Sklad2Reports';
import { Sklad2RolesSync } from './components/Sklad2RolesSync';
import { Sklad2Sales } from './components/Sklad2Sales';
import { useOnlineStatus, usePWAInstall } from './hooks/usePWA';
import { useSklad2Store } from './store/useSklad2Store';
import { CurrencyCode, Sklad2Section } from './types';
import { CURRENCIES } from './utils/currency';
import { formatDateTimeFull } from './utils/qrAndSync';

interface Sklad2AppProps {
  onSwitchToApp1: () => void;
}

const NAV_ITEMS: { id: Sklad2Section; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Итоги месяца', icon: LayoutDashboard },
  { id: 'inventory', label: 'Склад товаров', icon: Boxes },
  { id: 'added_db', label: 'База QR и прихода', icon: Database },
  { id: 'sales', label: 'Продажи', icon: ShoppingCart },
  { id: 'chats', label: 'Чаты', icon: MessageSquare },
  { id: 'auto_order', label: 'Автозакуп', icon: ShoppingBag },
  { id: 'counterparties', label: 'Покупатели / Продавцы', icon: Users },
  { id: 'reports', label: 'Отчеты спроса', icon: BarChart3 },
  { id: 'documents', label: 'Документы', icon: FileText },
  { id: 'goals', label: 'Цели и копилки', icon: Target },
  { id: 'debts', label: 'Долги', icon: Wallet },
  { id: 'roles_sync', label: 'Роли, курсы и синхр.', icon: Shield },
];

export function Sklad2App({ onSwitchToApp1 }: Sklad2AppProps) {
  const {
    state,
    setCurrency,
    updateRates,
    setActiveRole,
    updateRolePermission,
    updatePermissions,
    setSubscriptionPlan,
    addOrUpdateProduct,
    deleteProduct,
    createSale,
    returnSale,
    applyInventoryAudit,
    addDebt,
    payDebt,
    addExpense,
    addDocument,
    addGoal,
    updateGoalBalance,
    upsertCounterparty,
    sendChatMessage,
    importFullSnapshot,
    resetAllData,
  } = useSklad2Store();

  const [section, setSection] = useState<Sklad2Section>('overview');
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [calcOpen, setCalcOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [permissionsOpen, setPermissionsOpen] = useState(!state.permissions.onboarded);
  const [iosGuideOpen, setIosGuideOpen] = useState(false);
  const [toasts, setToasts] = useState<{ id: string; type: 'success' | 'error'; text: string }[]>([]);

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('techsklad_theme') === 'dark';
    } catch {
      return false;
    }
  });

  const [manualOffline, setManualOffline] = useState<boolean>(() => {
    try {
      return localStorage.getItem('atlassklad_manual_offline') === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
      localStorage.setItem('techsklad_theme', 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem('techsklad_theme', 'light');
    }
  }, [darkMode]);

  useEffect(() => {
    try {
      localStorage.setItem('atlassklad_manual_offline', String(manualOffline));
    } catch {
      // ignore
    }
  }, [manualOffline]);

  const isOnline = useOnlineStatus();
  const effectiveOnline = isOnline && !manualOffline;
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  const notify = useCallback((type: 'success' | 'error', text: string) => {
    const id = `${Date.now()}_${Math.random()}`;
    setToasts((p) => [...p, { id, type, text }]);
    window.setTimeout(() => {
      setToasts((p) => p.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const perms = state.rolePermissions[state.activeRole];
  const activeNav = NAV_ITEMS.find((n) => n.id === section) || NAV_ITEMS[0];

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-16 lg:pb-0">
      {/* Mobile Sidebar Drawer */}
      {mobileDrawerOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/50 lg:hidden"
          onClick={() => setMobileDrawerOpen(false)}
        />
      )}

      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 w-64 shrink-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col justify-between transition-transform duration-150 lg:translate-x-0 no-print ${
          mobileDrawerOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex flex-col min-h-0 flex-1">
          <div className="h-14 px-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
            <span className="font-display text-lg font-bold tracking-tight">АтласСклад</span>
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(false)}
              className="lg:hidden p-2 rounded-lg text-slate-400"
              aria-label="Закрыть"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <nav className="p-3 space-y-0.5 overflow-y-auto flex-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSection(item.id);
                    setMobileDrawerOpen(false);
                  }}
                  className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap min-h-[40px] ${
                    active
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate flex-1 text-left">{item.label}</span>
                  {(item.id === 'chats' || item.id === 'goals' || item.id === 'documents') && (
                    <span
                      className={`text-[9px] font-mono px-1.5 py-0.5 rounded ${
                        active
                          ? 'bg-white/20 text-white'
                          : state.subscriptionPlan === 'free'
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                            : 'bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400'
                      }`}
                    >
                      PRO
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* App Switcher & Folder Download */}
        <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-2 shrink-0 bg-slate-50/70 dark:bg-slate-950/50">
          <div className="flex items-center justify-between text-[11px] text-slate-500 px-1">
            <span>Роль: {perms.label}</span>
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
              title="Сменить тему"
            >
              {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>
          </div>

          <button
            type="button"
            onClick={onSwitchToApp1}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[38px]"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            Открыть ТехСклад (Прил. 1)
          </button>

          <button
            type="button"
            onClick={() => {
              downloadAppFolderZip('app1');
              notify('success', 'Архив папки файлов Приложения 1 (ТехСклад) скачан');
            }}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded-lg border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-950/40 min-h-[38px]"
          >
            <FolderArchive className="w-3.5 h-3.5" />
            Папка файлов (ZIP)
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="h-14 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-3 sm:px-6 flex items-center justify-between gap-3 sticky top-0 z-30 no-print">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 min-h-[40px] min-w-[40px] flex items-center justify-center"
              aria-label="Меню"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
              {activeNav.label}
            </h1>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Interactive Online / Offline Mode Toggle */}
            <button
              type="button"
              onClick={() => {
                if (!isOnline) {
                  notify('error', 'Нет подключения к сети — приложение работает в офлайн-режиме');
                  return;
                }
                const next = !manualOffline;
                setManualOffline(next);
                notify(
                  'success',
                  next
                    ? 'Включен автономный офлайн-режим: все данные сохраняются локально'
                    : 'Онлайн-режим включен'
                );
              }}
              title="Нажмите для переключения автономного офлайн-режима"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors min-h-[38px] ${
                effectiveOnline
                  ? 'border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-400 bg-emerald-50/70 dark:bg-emerald-950/30 hover:bg-emerald-100/70'
                  : 'border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50'
              }`}
            >
              {effectiveOnline ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
              <span>{effectiveOnline ? 'Онлайн' : 'Офлайн'}</span>
            </button>

            {/* Visible Light / Dark Theme Toggle */}
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              title={darkMode ? 'Включить светлую тему' : 'Включить темную тему'}
              aria-label={darkMode ? 'Светлая тема' : 'Темная тема'}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[38px] min-w-[38px] flex items-center justify-center"
            >
              {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            </button>

            {/* Global Currency Switcher */}
            <select
              value={state.currency}
              onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
              aria-label="Валюта отображения"
              className="px-2 sm:px-2.5 py-1.5 text-xs font-mono font-semibold bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 min-h-[38px]"
            >
              {CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} ({c.symbol})
                </option>
              ))}
            </select>

            {/* Calculator Trigger */}
            <button
              type="button"
              onClick={() => setCalcOpen(true)}
              title="Калькулятор (простой и тех. учет)"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[38px] min-w-[38px] flex items-center justify-center"
            >
              <Calculator className="w-4 h-4" />
            </button>

            {/* History Icon Trigger */}
            <button
              type="button"
              onClick={() => setHistoryOpen(true)}
              title="История всех операций"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[38px] min-w-[38px] flex items-center justify-center"
            >
              <History className="w-4 h-4" />
            </button>

            {/* App QR / Permissions button */}
            <button
              type="button"
              onClick={() => setPermissionsOpen(true)}
              title="QR-код приложения и разрешения"
              className="hidden sm:flex p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[38px] min-w-[38px] items-center justify-center"
            >
              <QrCode className="w-4 h-4" />
            </button>

            {/* PWA Install Button */}
            {!isInstalled && isInstallable && (
              <button
                type="button"
                onClick={install}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 min-h-[38px] whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Установить</span>
              </button>
            )}
            {!isInstalled && !isInstallable && isIOS && (
              <button
                type="button"
                onClick={() => setIosGuideOpen(true)}
                className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 min-h-[38px]"
              >
                На экран
              </button>
            )}
          </div>
        </header>

        {/* Active Offline Banner when offline or manual offline mode enabled */}
        {!effectiveOnline && (
          <div className="bg-amber-50 dark:bg-amber-950/60 border-b border-amber-200 dark:border-amber-800 px-4 py-2 text-xs text-amber-900 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2 no-print">
            <span>
              <strong>Автономный офлайн-режим:</strong> склад, продажи, долги, калькулятор, документы и локальная база работают без интернета и сохраняются на устройстве.
            </span>
            {isOnline && manualOffline && (
              <button
                type="button"
                onClick={() => setManualOffline(false)}
                className="px-2.5 py-1 rounded bg-amber-600 text-white font-medium"
              >
                Вернуться в онлайн
              </button>
            )}
          </div>
        )}

        {/* Active Module Content */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          {section === 'overview' && (
            <Sklad2Overview
              currency={state.currency}
              rates={state.rates}
              products={state.products}
              sales={state.sales}
              expenses={state.expenses}
              debts={state.debts}
              goals={state.goals}
              onAddExpense={addExpense}
              onNavigate={setSection}
              onNotify={notify}
            />
          )}

          {(section === 'inventory' || section === 'added_db') && (
            <Sklad2Inventory
              mode={section}
              currency={state.currency}
              rates={state.rates}
              products={state.products}
              addedDb={state.addedDb}
              audits={state.audits || []}
              counterparties={state.counterparties}
              canEdit={perms.canEditProducts}
              onSaveProduct={addOrUpdateProduct}
              onDeleteProduct={deleteProduct}
              onApplyAudit={applyInventoryAudit}
              onNotify={notify}
            />
          )}

          {section === 'sales' && (
            <Sklad2Sales
              currency={state.currency}
              rates={state.rates}
              products={state.products}
              counterparties={state.counterparties}
              sales={state.sales}
              canSell={perms.canSell}
              onCreateSale={createSale}
              onReturnSale={returnSale}
              onNotify={notify}
            />
          )}

          {section === 'debts' && (
            <Sklad2Debts
              currency={state.currency}
              rates={state.rates}
              debts={state.debts}
              counterparties={state.counterparties}
              canManage={perms.canManageDebts}
              onAddDebt={addDebt}
              onPayDebt={payDebt}
              onCreateDebtDocument={(d) => {
                addDocument({
                  type: 'debt_receipt',
                  title: `Расписка по долгу (${d.personName})`,
                  counterpartyName: d.personName,
                  date: d.exactDate,
                  amount: Math.max(0, d.amount - d.paidAmount),
                  bodyText: `Зафиксирован долг от ${d.exactDate}: ${d.whatOwed}. Срок возврата: ${d.dueDate}. ${d.notes}`,
                });
                notify('success', 'Долговая расписка создана во вкладке «Документы»');
                setSection('documents');
              }}
              onNotify={notify}
            />
          )}

          {section === 'auto_order' && (
            <Sklad2AutoOrder
              currency={state.currency}
              rates={state.rates}
              products={state.products}
              counterparties={state.counterparties}
              onCreateOrderDocument={(supplierName, amountKgs, bodyText) => {
                addDocument({
                  type: 'purchase_order',
                  title: `Заявка автозакупа (${supplierName})`,
                  counterpartyName: supplierName,
                  date: new Date().toISOString().slice(0, 10).replace(/-/g, '/'),
                  amount: amountKgs,
                  bodyText,
                });
              }}
              onNotify={notify}
            />
          )}

          {section === 'counterparties' && (
            <Sklad2Counterparties
              currency={state.currency}
              rates={state.rates}
              counterparties={state.counterparties}
              sales={state.sales}
              onSaveCounterparty={upsertCounterparty}
              onOpenChat={() => setSection('chats')}
              onNotify={notify}
            />
          )}

          {section === 'reports' && (
            <Sklad2Reports
              currency={state.currency}
              rates={state.rates}
              products={state.products}
              sales={state.sales}
              onNavigate={setSection}
              onNotify={notify}
            />
          )}

          {state.subscriptionPlan === 'free' &&
          (section === 'documents' || section === 'goals' || section === 'chats') ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 max-w-lg mx-auto text-center space-y-4 my-6">
              <div className="w-12 h-12 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
                <Lock className="w-6 h-6" />
              </div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Раздел «{activeNav.label}» доступен по подписке PRO
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Чаты с фото и аудиозвонками, финансовая копилка и оформление документов входят в платный тариф привилегий.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSubscriptionPlan('pro');
                  notify('success', 'Подписка PRO активирована');
                }}
                className="px-5 py-2.5 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700"
              >
                Активировать PRO (тест)
              </button>
            </div>
          ) : (
            <>
              {section === 'documents' && (
                <Sklad2Documents
                  currency={state.currency}
                  rates={state.rates}
                  documents={state.documents}
                  counterparties={state.counterparties}
                  canManage={perms.canManageDocuments}
                  onAddDocument={addDocument}
                  onNotify={notify}
                />
              )}

              {section === 'goals' && (
                <Sklad2Goals
                  currency={state.currency}
                  rates={state.rates}
                  goals={state.goals}
                  canManage={perms.canManageGoals}
                  onAddGoal={addGoal}
                  onUpdateGoal={updateGoalBalance}
                  onNotify={notify}
                />
              )}

              {section === 'chats' && (
                <Sklad2Chats
                  counterparties={state.counterparties}
                  messages={state.messages}
                  onSendMessage={sendChatMessage}
                  onNotify={notify}
                />
              )}
            </>
          )}

          {section === 'roles_sync' && (
            <Sklad2RolesSync
              state={state}
              onSetRole={setActiveRole}
              onSetPlan={setSubscriptionPlan}
              onUpdateRolePerm={updateRolePermission}
              onUpdateRates={updateRates}
              onImportSnapshot={importFullSnapshot}
              onResetAll={resetAllData}
              onOpenPermissionsModal={() => setPermissionsOpen(true)}
              onNotify={notify}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Thumb Navigation (<= 15% sticky height combined with compact header) */}
      <nav
        aria-label="Мобильная навигация"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 h-14 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-5 items-center no-print"
      >
        {(
          [
            ['overview', 'Итоги', LayoutDashboard],
            ['inventory', 'Склад', Boxes],
            ['sales', 'Продажи', ShoppingCart],
            ['chats', 'Чаты', MessageSquare],
          ] as const
        ).map(([id, label, Icon]) => {
          const active = section === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setSection(id)}
              className={`flex flex-col items-center justify-center h-full ${
                active ? 'text-blue-600 dark:text-blue-400' : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] font-medium mt-0.5">{label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileDrawerOpen(true)}
          className="flex flex-col items-center justify-center h-full text-slate-500 dark:text-slate-400"
        >
          <Menu className="w-5 h-5" />
          <span className="text-[10px] font-medium mt-0.5">Все</span>
        </button>
      </nav>

      {/* Operations History Slide-Over Drawer */}
      {historyOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/55 flex justify-end">
          <div className="bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 w-full max-w-md h-full flex flex-col shadow-2xl">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <History className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <h3 className="text-sm font-semibold">История операций ({state.history.length})</h3>
              </div>
              <button
                type="button"
                onClick={() => setHistoryOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {state.history.map((h) => (
                <div key={h.id} className="p-4 text-xs space-y-1">
                  <div className="flex items-center justify-between text-slate-400 font-mono">
                    <span>
                      {h.module} · {state.rolePermissions[h.actorRole]?.label || h.actorRole}
                    </span>
                    <span>{formatDateTimeFull(h.timestamp)}</span>
                  </div>
                  <div className="font-semibold text-slate-900 dark:text-slate-100">{h.action}</div>
                  <div className="text-slate-500 dark:text-slate-400">{h.details}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Dual Calculator Modal */}
      <Sklad2CalculatorModal
        open={calcOpen}
        currency={state.currency}
        rates={state.rates}
        onClose={() => setCalcOpen(false)}
      />

      {/* First-launch Permissions & App QR Modal */}
      <OnboardingPermissionsModal
        open={permissionsOpen}
        permissions={state.permissions}
        onUpdatePermissions={updatePermissions}
        onClose={() => setPermissionsOpen(false)}
        onNotify={notify}
      />

      {/* iOS Install Guide */}
      {iosGuideOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-sm w-full p-6 space-y-4">
            <h3 className="text-base font-semibold">Установка на iPhone / iPad</h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              1. Нажмите кнопку <strong>Поделиться</strong> внизу экрана Safari.
              <br />
              2. Выберите пункт <strong>На экран «Домой»</strong> для работы офлайн.
            </p>
            <button
              type="button"
              onClick={() => setIosGuideOpen(false)}
              className="w-full py-2.5 text-xs font-medium rounded-lg bg-blue-600 text-white"
            >
              Понятно
            </button>
          </div>
        </div>
      )}

      {/* Toasts */}
      {toasts.length > 0 && (
        <div className="fixed bottom-16 lg:bottom-5 right-4 z-50 flex flex-col gap-2 max-w-xs no-print">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`px-4 py-2.5 rounded-lg border text-xs shadow-md bg-white dark:bg-slate-900 ${
                t.type === 'success'
                  ? 'border-emerald-200 dark:border-emerald-800 text-slate-900 dark:text-slate-100'
                  : 'border-red-200 dark:border-red-800 text-red-700 dark:text-red-300'
              }`}
            >
              {t.text}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
