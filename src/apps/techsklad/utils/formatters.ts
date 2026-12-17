export function formatCurrency(value: number): string {
  return new Intl.NumberFormat('ru-RU', {
    style: 'currency',
    currency: 'RUB',
    maximumFractionDigits: value % 1 === 0 ? 0 : 2,
  }).format(value);
}

export function formatNumber(value: number, maxDecimals = 2): string {
  return new Intl.NumberFormat('ru-RU', {
    maximumFractionDigits: maxDecimals,
  }).format(value);
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatDateShort(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('ru-RU', {
    day: '2-digit',
    month: 'short',
  }).format(date);
}

export function formatDateFull(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
}

export function generateId(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function downloadCsv(filename: string, headers: string[], rows: (string | number)[][]): void {
  const escapeCell = (cell: string | number) => {
    const str = String(cell ?? '');
    if (str.includes(';') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvContent =
    '\uFEFF' +
    [headers.map(escapeCell).join(';'), ...rows.map((r) => r.map(escapeCell).join(';'))].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Deterministic visual bar pattern for barcode rendering in SVG
 */
export function buildBarcodeBars(code: string): { x: number; width: number }[] {
  const clean = code.replace(/\D/g, '').padEnd(13, '0').slice(0, 13);
  const bars: { x: number; width: number }[] = [];
  let cursor = 4;

  // Left guard
  bars.push({ x: cursor, width: 1.5 });
  cursor += 3;
  bars.push({ x: cursor, width: 1.5 });
  cursor += 3.5;

  for (let i = 0; i < clean.length; i++) {
    const digit = parseInt(clean[i], 10);
    const pattern = [
      [1, 2, 1, 1],
      [2, 1, 1, 1],
      [1, 1, 2, 1],
      [2, 2, 1, 1],
      [1, 2, 2, 1],
      [2, 1, 2, 1],
      [1, 1, 1, 2],
      [2, 1, 1, 2],
      [1, 2, 1, 2],
      [1, 1, 2, 2],
    ][digit];

    for (let j = 0; j < pattern.length; j++) {
      const w = pattern[j] * 1.25;
      if (j % 2 === 0) {
        bars.push({ x: cursor, width: w });
      }
      cursor += w + 0.6;
    }

    if (i === 5) {
      // Center guard
      bars.push({ x: cursor, width: 1.5 });
      cursor += 3;
      bars.push({ x: cursor, width: 1.5 });
      cursor += 3.5;
    }
  }

  // Right guard
  bars.push({ x: cursor, width: 1.5 });
  cursor += 3;
  bars.push({ x: cursor, width: 1.5 });

  return bars;
}
