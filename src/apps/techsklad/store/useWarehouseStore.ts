import { useCallback, useEffect, useState } from 'react';
import { INITIAL_WAREHOUSE_STATE } from '../data/seedData';
import {
  AuditLineItem,
  Counterparty,
  InventoryAuditRecord,
  MovementType,
  PaymentMethod,
  Product,
  SaleItem,
  SaleOrder,
  StockMovement,
  WarehouseState,
  WarehouseZone,
} from '../types/inventory';
import { generateId } from '../utils/formatters';

const STORAGE_KEY = 'techsklad_erp_state_v1';

function loadInitialState(): WarehouseState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL_WAREHOUSE_STATE;
    const parsed = JSON.parse(raw) as Partial<WarehouseState>;
    if (
      Array.isArray(parsed.products) &&
      Array.isArray(parsed.sales) &&
      Array.isArray(parsed.movements) &&
      Array.isArray(parsed.counterparties)
    ) {
      return {
        products: parsed.products,
        counterparties: parsed.counterparties,
        sales: parsed.sales,
        movements: parsed.movements,
        audits: Array.isArray(parsed.audits) ? parsed.audits : [],
      };
    }
  } catch {
    // Fallback to initial seed
  }
  return INITIAL_WAREHOUSE_STATE;
}

export interface CreateSaleInput {
  clientId: string;
  items: { productId: string; qty: number; price: number }[];
  discountPercent: number;
  paymentMethod: PaymentMethod;
  status: 'completed' | 'pending_payment';
  manager: string;
  note: string;
}

export interface RecordMovementInput {
  type: Exclude<MovementType, 'shipment' | 'inventory_adjust'>;
  productId: string;
  qty: number;
  unitCost?: number;
  toZone?: WarehouseZone;
  counterpartyName?: string;
  reason: string;
  responsible: string;
  batchNumber?: string;
}

export function useWarehouseStore() {
  const [state, setState] = useState<WarehouseState>(loadInitialState);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }, [state]);

  const upsertProduct = useCallback((productData: Omit<Product, 'id' | 'updatedAt'> & { id?: string }) => {
    const now = new Date().toISOString();
    setState((prev) => {
      if (productData.id) {
        return {
          ...prev,
          products: prev.products.map((p) =>
            p.id === productData.id ? { ...p, ...productData, updatedAt: now } : p
          ),
        };
      }
      const newProduct: Product = {
        ...productData,
        id: generateId('prod'),
        updatedAt: now,
      };
      const initialMovement: StockMovement | null =
        newProduct.quantity > 0
          ? {
              id: generateId('mov'),
              docNumber: `ПН-${new Date().getFullYear()}-${String(prev.movements.length + 101).padStart(4, '0')}`,
              type: 'receipt',
              createdAt: now,
              productId: newProduct.id,
              productName: newProduct.name,
              sku: newProduct.sku,
              unit: newProduct.unit,
              qtyDelta: newProduct.quantity,
              unitCost: newProduct.costPrice,
              toZone: newProduct.zone,
              reason: 'Начальный ввод остатков при создании позиции',
              responsible: 'Ержигит Т.',
              batchNumber: newProduct.batchNumber,
            }
          : null;

      return {
        ...prev,
        products: [newProduct, ...prev.products],
        movements: initialMovement ? [initialMovement, ...prev.movements] : prev.movements,
      };
    });
  }, []);

  const deleteProduct = useCallback((productId: string) => {
    setState((prev) => ({
      ...prev,
      products: prev.products.filter((p) => p.id !== productId),
    }));
  }, []);

  const createSale = useCallback((input: CreateSaleInput): { ok: boolean; error?: string; sale?: SaleOrder } => {
    let createdSale: SaleOrder | undefined;
    let errorMsg: string | undefined;

    setState((prev) => {
      const client = prev.counterparties.find((c) => c.id === input.clientId);
      if (!client) {
        errorMsg = 'Выберите покупателя';
        return prev;
      }
      if (input.items.length === 0) {
        errorMsg = 'Добавьте хотя бы одну позицию в чек';
        return prev;
      }

      const saleItems: SaleItem[] = [];
      for (const line of input.items) {
        const prod = prev.products.find((p) => p.id === line.productId);
        if (!prod) {
          errorMsg = 'Товар не найден на складе';
          return prev;
        }
        const available = prod.quantity - prod.reserved;
        if (line.qty <= 0 || line.qty > available) {
          errorMsg = `Недостаточно свободного остатка для «${prod.name}» (доступно ${available} ${prod.unit})`;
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
          vatRate: prod.vatRate,
        });
      }

      const now = new Date().toISOString();
      const docNumber = `РН-${new Date().getFullYear()}-${String(prev.sales.length + 41).padStart(4, '0')}`;
      const subtotal = saleItems.reduce((sum, item) => sum + item.qty * item.price, 0);
      const discountAmount = Math.round((subtotal * input.discountPercent) / 100);
      const totalAmount = Math.max(0, subtotal - discountAmount);
      const totalCost = saleItems.reduce((sum, item) => sum + item.qty * item.costPrice, 0);
      const vatAmount = saleItems.reduce((sum, item) => {
        const lineTotal = item.qty * item.price * (1 - input.discountPercent / 100);
        return sum + Math.round((lineTotal * item.vatRate) / (100 + item.vatRate));
      }, 0);

      const newSale: SaleOrder = {
        id: generateId('sale'),
        docNumber,
        createdAt: now,
        clientId: client.id,
        clientName: client.name,
        items: saleItems,
        discountPercent: input.discountPercent,
        subtotal,
        discountAmount,
        totalAmount,
        totalCost,
        vatAmount,
        paymentMethod: input.paymentMethod,
        status: input.status,
        manager: input.manager || 'Ержигит Т.',
        note: input.note,
      };
      createdSale = newSale;

      const updatedProducts = prev.products.map((p) => {
        const soldLine = saleItems.find((i) => i.productId === p.id);
        if (!soldLine) return p;
        return {
          ...p,
          quantity: Math.max(0, p.quantity - soldLine.qty),
          updatedAt: now,
        };
      });

      const newMovements: StockMovement[] = saleItems.map((item) => {
        const prod = prev.products.find((p) => p.id === item.productId);
        return {
          id: generateId('mov'),
          docNumber,
          type: 'shipment',
          createdAt: now,
          productId: item.productId,
          productName: item.name,
          sku: item.sku,
          unit: item.unit,
          qtyDelta: -item.qty,
          unitCost: item.costPrice,
          fromZone: prod?.zone,
          counterpartyName: client.name,
          reason: `Реализация по документу ${docNumber}`,
          responsible: input.manager || 'Ержигит Т.',
        };
      });

      return {
        ...prev,
        products: updatedProducts,
        sales: [newSale, ...prev.sales],
        movements: [...newMovements, ...prev.movements],
      };
    });

    if (errorMsg) return { ok: false, error: errorMsg };
    return { ok: true, sale: createdSale };
  }, []);

  const markSalePaid = useCallback((saleId: string) => {
    setState((prev) => ({
      ...prev,
      sales: prev.sales.map((s) => (s.id === saleId ? { ...s, status: 'completed' } : s)),
    }));
  }, []);

  const returnSale = useCallback((saleId: string) => {
    setState((prev) => {
      const target = prev.sales.find((s) => s.id === saleId);
      if (!target || target.status === 'returned') return prev;
      const now = new Date().toISOString();

      const updatedProducts = prev.products.map((p) => {
        const line = target.items.find((i) => i.productId === p.id);
        if (!line) return p;
        return {
          ...p,
          quantity: p.quantity + line.qty,
          updatedAt: now,
        };
      });

      const returnMovements: StockMovement[] = target.items.map((item) => {
        const prod = prev.products.find((p) => p.id === item.productId);
        return {
          id: generateId('mov'),
          docNumber: `ВЗ-${target.docNumber.replace('РН-', '')}`,
          type: 'receipt',
          createdAt: now,
          productId: item.productId,
          productName: item.name,
          sku: item.sku,
          unit: item.unit,
          qtyDelta: item.qty,
          unitCost: item.costPrice,
          toZone: prod?.zone,
          counterpartyName: target.clientName,
          reason: `Возврат покупателя по накладной ${target.docNumber}`,
          responsible: target.manager,
        };
      });

      return {
        ...prev,
        products: updatedProducts,
        sales: prev.sales.map((s) => (s.id === saleId ? { ...s, status: 'returned' } : s)),
        movements: [...returnMovements, ...prev.movements],
      };
    });
  }, []);

  const recordMovement = useCallback((input: RecordMovementInput): { ok: boolean; error?: string } => {
    let errorMsg: string | undefined;

    setState((prev) => {
      const prod = prev.products.find((p) => p.id === input.productId);
      if (!prod) {
        errorMsg = 'Товар не найден';
        return prev;
      }
      if (input.qty <= 0) {
        errorMsg = 'Количество должно быть больше нуля';
        return prev;
      }
      if (input.type === 'writeoff' && input.qty > prod.quantity) {
        errorMsg = `Нельзя списать больше текущего остатка (${prod.quantity} ${prod.unit})`;
        return prev;
      }

      const now = new Date().toISOString();
      const prefix =
        input.type === 'receipt' ? 'ПН' : input.type === 'writeoff' ? 'АС' : 'ПМ';
      const docNumber = `${prefix}-${new Date().getFullYear()}-${String(prev.movements.length + 101).padStart(4, '0')}`;

      const updatedProducts = prev.products.map((p) => {
        if (p.id !== prod.id) return p;

        if (input.type === 'receipt') {
          const incomingCost = input.unitCost && input.unitCost > 0 ? input.unitCost : p.costPrice;
          const totalVal = p.quantity * p.costPrice + input.qty * incomingCost;
          const newQty = p.quantity + input.qty;
          const weightedCost = newQty > 0 ? Math.round(totalVal / newQty) : incomingCost;
          return {
            ...p,
            quantity: newQty,
            costPrice: weightedCost,
            batchNumber: input.batchNumber || p.batchNumber,
            zone: input.toZone || p.zone,
            updatedAt: now,
          };
        }

        if (input.type === 'writeoff') {
          return {
            ...p,
            quantity: Math.max(0, p.quantity - input.qty),
            updatedAt: now,
          };
        }

        // Transfer updates zone
        return {
          ...p,
          zone: input.toZone || p.zone,
          updatedAt: now,
        };
      });

      const movement: StockMovement = {
        id: generateId('mov'),
        docNumber,
        type: input.type,
        createdAt: now,
        productId: prod.id,
        productName: prod.name,
        sku: prod.sku,
        unit: prod.unit,
        qtyDelta: input.type === 'writeoff' ? -input.qty : input.qty,
        unitCost: input.unitCost ?? prod.costPrice,
        fromZone: input.type !== 'receipt' ? prod.zone : undefined,
        toZone: input.type !== 'writeoff' ? input.toZone || prod.zone : undefined,
        counterpartyName: input.counterpartyName,
        reason: input.reason,
        responsible: input.responsible || 'Ержигит Т.',
        batchNumber: input.batchNumber,
      };

      return {
        ...prev,
        products: updatedProducts,
        movements: [movement, ...prev.movements],
      };
    });

    if (errorMsg) return { ok: false, error: errorMsg };
    return { ok: true };
  }, []);

  const applyInventoryAudit = useCallback(
    (zone: WarehouseZone | 'Все зоны', responsible: string, counts: Record<string, number>) => {
      setState((prev) => {
        const now = new Date().toISOString();
        const docNumber = `ИНВ-${new Date().getFullYear()}-${String(prev.audits.length + 5).padStart(4, '0')}`;
        const items: AuditLineItem[] = [];
        const newMovements: StockMovement[] = [];

        const updatedProducts = prev.products.map((p) => {
          if (zone !== 'Все зоны' && p.zone !== zone) return p;
          const actualQty = counts[p.id] ?? p.quantity;
          const diff = actualQty - p.quantity;
          items.push({
            productId: p.id,
            sku: p.sku,
            name: p.name,
            unit: p.unit,
            expectedQty: p.quantity,
            actualQty,
            diff,
            costPrice: p.costPrice,
          });
          if (diff !== 0) {
            newMovements.push({
              id: generateId('mov'),
              docNumber,
              type: 'inventory_adjust',
              createdAt: now,
              productId: p.id,
              productName: p.name,
              sku: p.sku,
              unit: p.unit,
              qtyDelta: diff,
              unitCost: p.costPrice,
              toZone: p.zone,
              reason: `Корректировка по акту инвентаризации ${docNumber}`,
              responsible: responsible || 'Ержигит Т.',
            });
            return { ...p, quantity: actualQty, updatedAt: now };
          }
          return p;
        });

        const discrepanciesCount = items.filter((i) => i.diff !== 0).length;
        const netValueDiff = items.reduce((sum, i) => sum + i.diff * i.costPrice, 0);

        const auditRecord: InventoryAuditRecord = {
          id: generateId('aud'),
          docNumber,
          createdAt: now,
          zone,
          responsible: responsible || 'Ержигит Т.',
          totalItemsChecked: items.length,
          discrepanciesCount,
          netValueDiff,
          items,
        };

        return {
          ...prev,
          products: updatedProducts,
          movements: [...newMovements, ...prev.movements],
          audits: [auditRecord, ...prev.audits],
        };
      });
    },
    []
  );

  const upsertCounterparty = useCallback((cp: Omit<Counterparty, 'id'> & { id?: string }) => {
    setState((prev) => {
      if (cp.id) {
        return {
          ...prev,
          counterparties: prev.counterparties.map((c) => (c.id === cp.id ? { ...c, ...cp } : c)),
        };
      }
      return {
        ...prev,
        counterparties: [{ ...cp, id: generateId('cp') }, ...prev.counterparties],
      };
    });
  }, []);

  const resetDemoData = useCallback(() => {
    setState(INITIAL_WAREHOUSE_STATE);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(INITIAL_WAREHOUSE_STATE));
  }, []);

  const importJsonState = useCallback((jsonText: string): { ok: boolean; error?: string } => {
    try {
      const parsed = JSON.parse(jsonText) as Partial<WarehouseState>;
      if (
        !Array.isArray(parsed.products) ||
        !Array.isArray(parsed.sales) ||
        !Array.isArray(parsed.movements) ||
        !Array.isArray(parsed.counterparties)
      ) {
        return { ok: false, error: 'Некорректная структура файла резервной копии' };
      }
      setState({
        products: parsed.products,
        sales: parsed.sales,
        movements: parsed.movements,
        counterparties: parsed.counterparties,
        audits: Array.isArray(parsed.audits) ? parsed.audits : [],
      });
      return { ok: true };
    } catch {
      return { ok: false, error: 'Ошибка чтения JSON-файла' };
    }
  }, []);

  return {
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
  };
}
