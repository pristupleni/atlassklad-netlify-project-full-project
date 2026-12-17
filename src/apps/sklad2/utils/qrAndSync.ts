/**
 * Deterministic visual QR-style 2D matrix generator (21x21 modules with finder patterns)
 * Used for rendering crisp SVG QR codes for products and app-sharing / sync.
 */
export function buildQrMatrix(payload: string): boolean[][] {
  const size = 21;
  const grid: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));

  const drawFinder = (top: number, left: number) => {
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        const isEdge = r === 0 || r === 6 || c === 0 || c === 6;
        const isCore = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        grid[top + r][left + c] = isEdge || isCore;
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    grid[6][i] = i % 2 === 0;
    grid[i][6] = i % 2 === 0;
  }

  // Deterministic data hash fill
  let hash = 2166136261;
  for (let i = 0; i < payload.length; i++) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const inTopLeft = r < 8 && c < 8;
      const inTopRight = r < 8 && c >= size - 8;
      const inBottomLeft = r >= size - 8 && c < 8;
      const isTiming = r === 6 || c === 6;
      if (inTopLeft || inTopRight || inBottomLeft || isTiming) continue;

      const bitSeed = (hash ^ (r * 31 + c * 17) ^ (payload.charCodeAt((r + c) % Math.max(1, payload.length)) || 7)) >>> 0;
      grid[r][c] = (bitSeed & 1) === 1 || (bitSeed % 5 === 0);
    }
  }

  return grid;
}

export function formatYmdSlash(dateInput: Date | string): string {
  const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  if (Number.isNaN(d.getTime())) return String(dateInput);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}/${m}/${day}`;
}

export function formatDateTimeFull(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('ru-RU', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(d);
}

export function calculateReorderDate(quantity: number, minStock: number, dailyRate: number): string {
  const now = new Date('2026-12-16T12:00:00');
  if (dailyRate <= 0) {
    now.setDate(now.getDate() + 30);
    return formatYmdSlash(now);
  }
  const bufferDays = Math.max(0, Math.floor((quantity - minStock) / dailyRate));
  now.setDate(now.getDate() + bufferDays);
  return formatYmdSlash(now);
}

export function buildTelegramShareUrl(text: string, username?: string): string {
  const encoded = encodeURIComponent(text);
  if (username && username.trim()) {
    const clean = username.trim().replace(/^@/, '');
    return `https://t.me/${clean}?text=${encoded}`;
  }
  return `https://t.me/share/url?url=${encodeURIComponent('https://atlassklad.app')}&text=${encoded}`;
}

export function buildWhatsAppUrl(text: string, phone?: string): string {
  const encoded = encodeURIComponent(text);
  const digits = (phone || '').replace(/\D/g, '');
  if (digits.length >= 9) {
    return `https://wa.me/${digits}?text=${encoded}`;
  }
  return `https://wa.me/?text=${encoded}`;
}

export function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
