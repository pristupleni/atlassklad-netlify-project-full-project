import { useCallback, useEffect, useState } from 'react';
import { INITIAL_SKLAD2_STATE } from '../data/seedData';
import {
  AddedItemDbRecord,
  AppPermissions,
  AuditRecord2,
  ChatAttachment,
  CurrencyCode,
  DebtRecord,
  ExchangeRates,
  ExpenseRecord,
  FinancialGoal,
  OperationHistoryEntry,
  RolePermissions,
  Sklad2Counterparty,
  Sklad2Document,
  Sklad2Product,
  Sklad2Sale,
  Sklad2SaleItem,
  Sklad2State,
  SubscriptionPlan,
  UserRole,
} from '../types';
import { calculateReorderDate, formatYmdSlash } from '../utils/qrAndSync';

const STORAGE_KEY = 'atlassklad_v2_state';
const CHANNEL_NAME = 'atlassklad_sync_channel';

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

function loadState(): Sklad2State {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL_SKLAD2_STATE;
    const parsed = JSON.parse(raw) as Partial<Sklad2State>;
    if (Array.isArray(parsed.products) && Array.isArray(parsed.debts)) {
      return {
        ...INITIAL_SKLAD2_STATE,
        ...parsed,
        rates: { ...INITIAL_SKLAD2_STATE.rates, ...(parsed.rates || {}) },
        rolePermissions: {
          ...INITIAL_SKLAD2_STATE.rolePermissions,
          ...(parsed.rolePermissions || {}),
        },
        permissions: { ...INITIAL_SKLAD2_STATE.permissions, ...(parsed.permissions || {}) },
        subscriptionPlan: parsed.subscriptionPlan === 'free' ? 'free' : 'pro',
        audits: Array.isArray(parsed.audits) ? parsed.audits : [],
      };
    }
  } catch {
    // ignore corrupt storage
  }
  return { ...INITIAL_SKLAD2_STATE, subscriptionPlan: 'pro', audits: [] };
}

export function useSklad2Store() {
  const [state, setState] = useState<Sklad2State>(loadState);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      if (typeof BroadcastChannel !== 'undefined') {
        const bc = new BroadcastChannel(CHANNEL_NAME);
        bc.postMessage({ type: 'SYNC_STATE', payload: state });
        bc.close();
      }
    } catch {
      // Fallback: strip large base64 dataUrls if localStorage quota exceeded
      try {
        const compactState: Sklad2State = {
          ...state,
          messages: state.messages.map((m) =>
            m.media?.dataUrl ? { ...m, media: { ...m.media, dataUrl: undefined } } : m
          ),
        };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(compactState));
      } catch {
        // ignore quota errors
      }
    }
  }, [state]);

  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const bc = new BroadcastChannel(CHANNEL_NAME);
    bc.onmessage = (ev) => {
      if (ev.data?.type === 'SYNC_STATE' && ev.data?.payload) {
        setState(ev.data.payload);
      }
    };
    return () => bc.close();
  }, []);

  const appendHistory = (
    prev: Sklad2State,
    module: OperationHistoryEntry['module'],
    action: string,
    details: string
  ): OperationHistoryEntry[] => [
    {
      id: makeId('h'),
      timestamp: new Date().toISOString(),
      module,
      action,
      details,
      actorRole: prev.activeRole,
    },
    ...prev.history.slice(0, 149),
  ];

  const setCurrency = useCallback((currency: CurrencyCode) => {
    setState((prev) => ({ ...prev, currency }));
  }, []);

  const updateRates = useCallback((rates: ExchangeRates) => {
    setState((prev) => ({
      ...prev,
      rates,
      history: appendHistory(prev, 'Система', 'Обновлены курсы валют', 'Изменены обменные курсы'),
    }));
  }, []);

  const setActiveRole = useCallback((role: UserRole) => {
    setState((prev) => ({
      ...prev,
      activeRole: role,
      history: appendHistory(
        prev,
        'Система',
        'Смена активной роли',
        `Текущий профиль: ${prev.rolePermissions[role].label}`
      ),
    }));
  }, []);

  const updateRolePermission = useCallback(
    (role: UserRole, patch: Partial<RolePermissions>) => {
      setState((prev) => ({
        ...prev,
        rolePermissions: {
          ...prev.rolePermissions,
          [role]: { ...prev.rolePermissions[role], ...patch },
        },
        history: appendHistory(
          prev,
          'Система',
          'Изменены права роли',
          `Обновлены разрешения для роли «${prev.rolePermissions[role].label}»`
        ),
      }));
    },
    []
  );

  const updatePermissions = useCallback((patch: Partial<AppPermissions>) => {
    setState((prev) => ({
      ...prev,
      permissions: { ...prev.permissions, ...patch },
    }));
  }, []);

  const setSubscriptionPlan = useCallback((subscriptionPlan: SubscriptionPlan) => {
    setState((prev) => ({
      ...prev,
      subscriptionPlan,
      history: appendHistory(
        prev,
        'Система',
        `Тариф переключен на ${subscriptionPlan === 'pro' ? 'PRO (Подписка)' : 'Базовый'}`,
        'Управление платными привилегиями: Чаты, Копилка, Документы'
      ),
    }));
  }, []);

  const addOrUpdateProduct = useCallback(
    (
      data: Omit<Sklad2Product, 'id' | 'addedAt' | 'recommendedReorderDate'> & {
        id?: string;
        qtyToAdd?: number;
      },
      source: 'manual' | 'qr'
    ) => {
      const now = new Date().toISOString();
      setState((prev) => {
        const existing = data.id ? prev.products.find((p) => p.id === data.id) : undefined;
        const reorderDate = calculateReorderDate(data.quantity, data.minStock, data.dailySalesRate);

        if (existing) {
          const updated: Sklad2Product = {
            ...existing,
            ...data,
            recommendedReorderDate: reorderDate,
          };
          const dbEntry: AddedItemDbRecord | null =
            data.qtyToAdd && data.qtyToAdd > 0
              ? {
                  id: makeId('adb'),
                  productId: updated.id,
                  sku: updated.sku,
                  qrPayload: updated.qrCode,
                  name: updated.name,
                  qtyAdded: data.qtyToAdd,
                  unit: updated.unit,
                  source,
                  addedAt: now,
                  recommendedReorderDate: reorderDate,
                  operatorRole: prev.activeRole,
                  syncedToMainStock: true,
                }
              : null;

          return {
            ...prev,
            products: prev.products.map((p) => (p.id === existing.id ? updated : p)),
            addedDb: dbEntry ? [dbEntry, ...prev.addedDb] : prev.addedDb,
            history: appendHistory(
              prev,
              source === 'qr' ? 'База QR' : 'Склад',
              `Обновлен товар «${updated.name}»`,
              `Остаток: ${updated.quantity} ${updated.unit} · Закуп до ${reorderDate}`
            ),
            lastSyncedAt: now,
          };
        }

        const newId = makeId('p2');
        const created: Sklad2Product = {
          ...data,
          id: newId,
          addedAt: now,
          addedVia: source,
          recommendedReorderDate: reorderDate,
        };
        const dbEntry: AddedItemDbRecord = {
          id: makeId('adb'),
          productId: newId,
          sku: created.sku,
          qrPayload: created.qrCode,
          name: created.name,
          qtyAdded: created.quantity,
          unit: created.unit,
          source,
          addedAt: now,
          recommendedReorderDate: reorderDate,
          operatorRole: prev.activeRole,
          syncedToMainStock: true,
        };

        return {
          ...prev,
          products: [created, ...prev.products],
          addedDb: [dbEntry, ...prev.addedDb],
          history: appendHistory(
            prev,
            source === 'qr' ? 'База QR' : 'Склад',
            `Добавлен товар (${source === 'qr' ? 'QR-скан' : 'вручную'}): ${created.name}`,
            `+${created.quantity} ${created.unit} · Реком. закуп: ${reorderDate}`
          ),
          lastSyncedAt: now,
        };
      });
    },
    []
  );

  const deleteProduct = useCallback((productId: string) => {
    setState((prev) => {
      const target = prev.products.find((p) => p.id === productId);
      return {
        ...prev,
        products: prev.products.filter((p) => p.id !== productId),
        history: appendHistory(
          prev,
          'Склад',
          `Удален товар ${target?.name || productId}`,
          `SKU: ${target?.sku || '—'}`
        ),
      };
    });
  }, []);

  const createSale = useCallback(
    (input: {
      clientId: string;
      items: { productId: string; qty: number; price: number }[];
      discountPct: number;
      paymentType: Sklad2Sale['paymentType'];
    }): { ok: boolean; error?: string; sale?: Sklad2Sale } => {
      let error: string | undefined;
      let createdSale: Sklad2Sale | undefined;

      setState((prev) => {
        const client = prev.counterparties.find((c) => c.id === input.clientId);
        if (!client) {
          error = 'Выберите покупателя';
          return prev;
        }
        if (input.items.length === 0) {
          error = 'Корзина пуста';
          return prev;
        }

        const saleItems: Sklad2SaleItem[] = [];
        for (const line of input.items) {
          const prod = prev.products.find((p) => p.id === line.productId);
          if (!prod || line.qty <= 0 || line.qty > prod.quantity) {
            error = `Недостаточно остатка: ${prod?.name || 'товар'}`;
            return prev;
          }
          saleItems.push({
            productId: prod.id,
            sku: prod.sku,
            name: prod.name,
            unit: prod.unit,
            qty: line.qty,
            price: line.price,
            costPrice: prod.costPrice,
          });
        }

        const now = new Date().toISOString();
        const subtotal = saleItems.reduce((s, i) => s + i.qty * i.price, 0);
        const totalAmount = Math.max(0, Math.round(subtotal * (1 - input.discountPct / 100)));
        const totalCost = saleItems.reduce((s, i) => s + i.qty * i.costPrice, 0);
        const docNumber = `АС-${new Date().getFullYear()}-${String(prev.sales.length + 101).padStart(4, '0')}`;

        const sale: Sklad2Sale = {
          id: makeId('s2'),
          docNumber,
          createdAt: now,
          clientId: client.id,
          clientName: client.name,
          items: saleItems,
          subtotal,
          discountPct: input.discountPct,
          totalAmount,
          totalCost,
          paymentType: input.paymentType,
          status: 'completed',
        };
        createdSale = sale;

        const updatedProducts = prev.products.map((p) => {
          const sold = saleItems.find((i) => i.productId === p.id);
          if (!sold) return p;
          const nextQty = Math.max(0, p.quantity - sold.qty);
          return {
            ...p,
            quantity: nextQty,
            recommendedReorderDate: calculateReorderDate(nextQty, p.minStock, p.dailySalesRate),
          };
        });

        let updatedDebts = prev.debts;
        if (input.paymentType === 'debt') {
          const due = new Date();
          due.setDate(due.getDate() + 14);
          updatedDebts = [
            {
              id: makeId('dbt'),
              direction: 'owed_to_me',
              personName: client.name,
              counterpartyId: client.id,
              whatOwed: `Накладная ${docNumber}: ${saleItems.map((i) => `${i.name} (${i.qty} ${i.unit})`).join(', ')}`,
              amount: totalAmount,
              paidAmount: 0,
              exactDate: formatYmdSlash(now),
              dueDate: formatYmdSlash(due),
              status: 'active',
              notes: 'Создано автоматически при продаже в долг',
            },
            ...prev.debts,
          ];
        }

        return {
          ...prev,
          products: updatedProducts,
          sales: [sale, ...prev.sales],
          debts: updatedDebts,
          history: appendHistory(
            prev,
            'Продажи',
            `Оформлена продажа ${docNumber}`,
            `${client.name} · ${saleItems.length} поз.${input.paymentType === 'debt' ? ' (В долг)' : ''}`
          ),
          lastSyncedAt: now,
        };
      });

      if (error) return { ok: false, error };
      return { ok: true, sale: createdSale };
    },
    []
  );

  const returnSale = useCallback((saleId: string) => {
    setState((prev) => {
      const target = prev.sales.find((s) => s.id === saleId);
      if (!target || target.status === 'returned') return prev;
      const now = new Date().toISOString();
      const updatedProducts = prev.products.map((p) => {
        const line = target.items.find((i) => i.productId === p.id);
        if (!line) return p;
        const nextQty = p.quantity + line.qty;
        return {
          ...p,
          quantity: nextQty,
          recommendedReorderDate: calculateReorderDate(nextQty, p.minStock, p.dailySalesRate),
        };
      });
      return {
        ...prev,
        products: updatedProducts,
        sales: prev.sales.map((s) => (s.id === saleId ? { ...s, status: 'returned' } : s)),
        history: appendHistory(
          prev,
          'Продажи',
          `Возврат по накладной ${target.docNumber}`,
          `${target.clientName} · остатки возвращены на склад`
        ),
        lastSyncedAt: now,
      };
    });
  }, []);

  const applyInventoryAudit = useCallback((zone: string, counts: Record<string, number>) => {
    setState((prev) => {
      const targetProducts = prev.products.filter((p) => zone === 'Все зоны' || p.zone === zone);
      let discrepancies = 0;
      let netDiffKgs = 0;

      const updatedProducts = prev.products.map((p) => {
        if (zone !== 'Все зоны' && p.zone !== zone) return p;
        const actual = counts[p.id] ?? p.quantity;
        const diff = actual - p.quantity;
        if (diff === 0) return p;
        discrepancies += 1;
        netDiffKgs += diff * p.costPrice;
        return {
          ...p,
          quantity: Math.max(0, actual),
          recommendedReorderDate: calculateReorderDate(
            Math.max(0, actual),
            p.minStock,
            p.dailySalesRate
          ),
        };
      });

      const now = new Date().toISOString();
      const docNumber = `ИНВ-${new Date().getFullYear()}-${String((prev.audits?.length || 0) + 1).padStart(3, '0')}`;
      const record: AuditRecord2 = {
        id: makeId('aud'),
        docNumber,
        createdAt: now,
        zone,
        totalChecked: targetProducts.length,
        discrepancies,
        netDiffKgs,
      };

      return {
        ...prev,
        products: updatedProducts,
        audits: [record, ...(prev.audits || [])],
        history: appendHistory(
          prev,
          'Инвентаризация',
          `Проведена ревизия ${docNumber} (${zone})`,
          `Проверено: ${targetProducts.length} поз., расхождений: ${discrepancies}`
        ),
        lastSyncedAt: now,
      };
    });
  }, []);

  const addDebt = useCallback((debt: Omit<DebtRecord, 'id'>) => {
    setState((prev) => ({
      ...prev,
      debts: [{ ...debt, id: makeId('dbt') }, ...prev.debts],
      history: appendHistory(
        prev,
        'Долги',
        debt.direction === 'owed_to_me' ? `Записан должник: ${debt.personName}` : `Записан мой долг: ${debt.personName}`,
        `${debt.whatOwed} · Дата: ${debt.exactDate}`
      ),
    }));
  }, []);

  const payDebt = useCallback((debtId: string, payAmountKgs: number) => {
    setState((prev) => {
      const target = prev.debts.find((d) => d.id === debtId);
      if (!target) return prev;
      const newPaid = Math.min(target.amount, target.paidAmount + Math.max(0, payAmountKgs));
      const settled = newPaid >= target.amount;
      return {
        ...prev,
        debts: prev.debts.map((d) =>
          d.id === debtId
            ? {
                ...d,
                paidAmount: newPaid,
                status: settled ? 'settled' : d.status,
              }
            : d
        ),
        history: appendHistory(
          prev,
          'Долги',
          settled ? `Долг полностью погашен (${target.personName})` : `Частичная оплата долга (${target.personName})`,
          target.whatOwed
        ),
      };
    });
  }, []);

  const addExpense = useCallback((expense: Omit<ExpenseRecord, 'id'>) => {
    setState((prev) => ({
      ...prev,
      expenses: [{ ...expense, id: makeId('exp') }, ...prev.expenses],
      history: appendHistory(prev, 'Расходы', `Расход: ${expense.title}`, `${expense.category} · ${expense.date}`),
    }));
  }, []);

  const addDocument = useCallback((doc: Omit<Sklad2Document, 'id' | 'docNumber'>) => {
    setState((prev) => {
      const num = `ДОК-${new Date().getFullYear()}-${String(prev.documents.length + 15).padStart(3, '0')}`;
      return {
        ...prev,
        documents: [{ ...doc, id: makeId('doc'), docNumber: num }, ...prev.documents],
        history: appendHistory(prev, 'Документы', `Оформлен документ ${num}`, `${doc.title} · ${doc.counterpartyName}`),
      };
    });
  }, []);

  const addGoal = useCallback((goal: Omit<FinancialGoal, 'id' | 'history'>) => {
    setState((prev) => ({
      ...prev,
      goals: [
        {
          ...goal,
          id: makeId('goal'),
          history:
            goal.currentAmount > 0
              ? [{ id: makeId('gh'), date: formatYmdSlash(new Date()), delta: goal.currentAmount, note: 'Начальный взнос' }]
              : [],
        },
        ...prev.goals,
      ],
      history: appendHistory(prev, 'Цели', `Создана цель «${goal.title}»`, `Срок: ${goal.deadline}`),
    }));
  }, []);

  const updateGoalBalance = useCallback((goalId: string, deltaKgs: number, note: string) => {
    setState((prev) => {
      const g = prev.goals.find((item) => item.id === goalId);
      if (!g) return prev;
      return {
        ...prev,
        goals: prev.goals.map((item) =>
          item.id === goalId
            ? {
                ...item,
                currentAmount: Math.max(0, item.currentAmount + deltaKgs),
                history: [
                  { id: makeId('gh'), date: formatYmdSlash(new Date()), delta: deltaKgs, note: note || 'Движение по копилке' },
                  ...item.history,
                ],
              }
            : item
        ),
        history: appendHistory(
          prev,
          'Цели',
          `${deltaKgs >= 0 ? 'Пополнение' : 'Снятие'} копилки «${g.title}»`,
          note || 'Финансовая операция'
        ),
      };
    });
  }, []);

  const upsertCounterparty = useCallback((cp: Omit<Sklad2Counterparty, 'id'> & { id?: string }) => {
    setState((prev) => {
      if (cp.id) {
        return {
          ...prev,
          counterparties: prev.counterparties.map((c) => (c.id === cp.id ? { ...c, ...cp } : c)),
        };
      }
      return {
        ...prev,
        counterparties: [{ ...cp, id: makeId('c2') }, ...prev.counterparties],
        history: appendHistory(prev, 'Система', `Добавлен контрагент: ${cp.name}`, cp.phone),
      };
    });
  }, []);

  const sendChatMessage = useCallback(
    (counterpartyId: string, text: string, attachment?: string, media?: ChatAttachment) => {
      if (!text.trim() && !media) return;
      setState((prev) => {
        const cp = prev.counterparties.find((c) => c.id === counterpartyId);
        return {
          ...prev,
          messages: [
            ...prev.messages,
            {
              id: makeId('msg'),
              counterpartyId,
              sender: 'me',
              text: text.trim() || (media ? `Вложение: ${media.name}` : ''),
              timestamp: new Date().toISOString(),
              attachment,
              media,
            },
          ],
          history: appendHistory(
            prev,
            'Чаты',
            `Сообщение для ${cp?.name || 'контрагента'}`,
            (text.trim() || media?.name || '').slice(0, 60)
          ),
        };
      });
    },
    []
  );

  const importFullSnapshot = useCallback((jsonText: string): { ok: boolean; error?: string } => {
    try {
      const parsed = JSON.parse(jsonText) as Partial<Sklad2State>;
      if (!Array.isArray(parsed.products) || !Array.isArray(parsed.debts)) {
        return { ok: false, error: 'Неверный формат файла синхронизации' };
      }
      const now = new Date().toISOString();
      setState((prev) => ({
        ...INITIAL_SKLAD2_STATE,
        ...parsed,
        lastSyncedAt: now,
        history: appendHistory(prev, 'Система', 'Синхронизация базы данных', 'Загружен внешний снимок данных'),
      }));
      return { ok: true };
    } catch {
      return { ok: false, error: 'Не удалось разобрать JSON/код синхронизации' };
    }
  }, []);

  const resetAllData = useCallback(() => {
    setState({
      ...INITIAL_SKLAD2_STATE,
      audits: [],
      permissions: { ...state.permissions, onboarded: true },
    });
  }, [state.permissions]);

  return {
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
  };
}
