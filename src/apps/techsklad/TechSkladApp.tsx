import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  Boxes,
  LayoutDashboard,
  Menu,
  Moon,
  Plus,
  ShoppingCart,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { AnalyticsView } from './components/AnalyticsView';
import { CounterpartiesView } from './components/CounterpartiesView';
import { DashboardView } from './components/DashboardView';
import { InventoryView } from './components/InventoryView';
import { MovementsView } from './components/MovementsView';
import { SalesView } from './components/SalesView';
import { ToastContainer, ToastMessage } from './components/Toast';
import { useWarehouseStore } from './store/useWarehouseStore';
import { AppSection } from './types/inventory';
import { generateId } from './utils/formatters';
import { downloadAppFolderZip } from '../../utils/zipExport';

const NAV_ITEMS: { id: AppSection; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'Обзор', icon: LayoutDashboard },
  { id: 'inventory', label: 'Склад и ТМЦ', icon: Boxes },
  { id: 'sales', label: 'Продажи и касса', icon: ShoppingCart },
  { id: 'movements', label: 'Движение и ревизия', icon: ArrowLeftRight },
  { id: 'counterparties', label: 'Контрагенты', icon: Users },
  { id: 'analytics', label: 'Аналитика и отчеты', icon: BarChart3 },
];

const SECTION_TITLES: Record<AppSection, { title: string; subtitle: string }> = {
  dashboard: {
    title: 'Операционная сводка',
    subtitle: 'Финансовые показатели реализации и состояние складских зон',
  },
  inventory: {
    title: 'Номенклатура и технический учет',
    subtitle: 'Каталог ТМЦ, серийный и партийный учет, штрихкодирование и остатки',
  },
  sales: {
    title: 'Продажи, отгрузки и накладные',
    subtitle: 'Оформление реализации со списанием остатков и печатью накладных',
  },
  movements: {
    title: 'Складские операции и инвентаризация',
    subtitle: 'Приёмка, акты списания, перемещения между зонами и сличительные ведомости',
  },
  counterparties: {
    title: 'Справочник контрагентов',
    subtitle: 'Поставщики, корпоративные заказчики и история взаиморасчетов',
  },
  analytics: {
    title: 'ABC-анализ и прогнозирование',
    subtitle: 'Оборачиваемость ассортимента, дозаказ и резервное копирование базы',
  },
};

interface TechSkladAppProps {
  onSwitchToApp2?: () => void;
}

export default function TechSkladApp({ onSwitchToApp2 }: TechSkladAppProps) {
  const {
    state,
    upsertProduct,
    deleteProduct,
    createSale,
    markSalePaid,
    returnSale,
    recordMovement,
    applyInventoryAudit,
    upsertCounterparty,
    resetDemoData,
    importJsonState,
  } = useWarehouseStore();

  const [section, setSection] = useState<AppSection>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [preselectedRestockId, setPreselectedRestockId] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('techsklad_theme') === 'dark';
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

  const notify = useCallback((type: 'success' | 'error', text: string) => {
    const id = generateId('toast');
    setToasts((prev) => [...prev, { id, type, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3800);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const handleQuickRestock = useCallback((productId: string) => {
    setPreselectedRestockId(productId);
    setSection('movements');
  }, []);

  const lowStockCount = useMemo(
    () => state.products.filter((p) => p.quantity <= p.minStock).length,
    [state.products]
  );

  const activeMeta = SECTION_TITLES[section];

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/50 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Left Sidebar (256px) */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 w-64 shrink-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col justify-between transition-transform duration-150 lg:translate-x-0 no-print ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div>
          <div className="h-16 px-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <button
              type="button"
              onClick={() => {
                setSection('dashboard');
                setMobileMenuOpen(false);
              }}
              className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap"
            >
              ТехСклад
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="lg:hidden p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              aria-label="Закрыть меню"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <nav className="p-3 space-y-1" aria-label="Основная навигация">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSection(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.id === 'inventory' && lowStockCount > 0 && (
                    <span
                      className={`font-mono text-xs tabular-nums ${
                        isActive ? 'text-blue-100' : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {lowStockCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Тема оформления</span>
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              <span>{darkMode ? 'Светлая' : 'Темная'}</span>
            </button>
          </div>
          <div className="text-[11px] text-slate-400 dark:text-slate-500 leading-relaxed">
            Позиций в учете: <span className="font-mono">{state.products.length}</span> · Документов:{' '}
            <span className="font-mono">{state.sales.length + state.movements.length}</span>
          </div>
          {onSwitchToApp2 && (
            <button
              type="button"
              onClick={onSwitchToApp2}
              className="w-full py-2 px-3 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors"
            >
              Перейти в АтласСклад (Прил. 2)
            </button>
          )}
          <button
            type="button"
            onClick={() => downloadAppFolderZip('app1')}
            className="w-full py-2 px-3 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            Скачать файлы ТехСклад (.zip)
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Header */}
        <header className="h-16 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-8 flex items-center justify-between gap-6 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300"
              aria-label="Открыть меню"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-semibold text-slate-900 dark:text-slate-100 truncate">
                {activeMeta.title}
              </h1>
              <p className="hidden sm:block text-xs text-slate-500 dark:text-slate-400 truncate">
                {activeMeta.subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setSection('sales')}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Оформить продажу
            </button>
          </div>
        </header>

        {/* Viewport Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {section === 'dashboard' && (
            <DashboardView
              products={state.products}
              sales={state.sales}
              movements={state.movements}
              onNavigate={setSection}
              onQuickRestock={handleQuickRestock}
            />
          )}

          {section === 'inventory' && (
            <InventoryView
              products={state.products}
              counterparties={state.counterparties}
              movements={state.movements}
              onUpsertProduct={upsertProduct}
              onDeleteProduct={deleteProduct}
              onQuickRestock={handleQuickRestock}
              onNotify={notify}
            />
          )}

          {section === 'sales' && (
            <SalesView
              products={state.products}
              counterparties={state.counterparties}
              sales={state.sales}
              onCreateSale={createSale}
              onMarkPaid={markSalePaid}
              onReturnSale={returnSale}
              onNotify={notify}
            />
          )}

          {section === 'movements' && (
            <MovementsView
              products={state.products}
              counterparties={state.counterparties}
              movements={state.movements}
              audits={state.audits}
              preselectedProductId={preselectedRestockId}
              onClearPreselect={() => setPreselectedRestockId(null)}
              onRecordMovement={recordMovement}
              onApplyAudit={applyInventoryAudit}
              onNotify={notify}
            />
          )}

          {section === 'counterparties' && (
            <CounterpartiesView
              counterparties={state.counterparties}
              sales={state.sales}
              movements={state.movements}
              onUpsertCounterparty={upsertCounterparty}
              onNotify={notify}
            />
          )}

          {section === 'analytics' && (
            <AnalyticsView
              state={state}
              products={state.products}
              sales={state.sales}
              onQuickRestock={handleQuickRestock}
              onImportJson={importJsonState}
              onResetDemo={resetDemoData}
              onNotify={notify}
            />
          )}
        </main>
      </div>

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
