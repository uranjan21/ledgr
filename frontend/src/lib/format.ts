/**
 * Shared formatting + small domain helpers.
 *
 * Single source of truth for money/date/FY/bytes/phone formatting so the same
 * value renders identically everywhere (these were previously re-implemented,
 * and divergently, across dashboard / billing / clients / reports / portal).
 */

/* ── Money (INR) ─────────────────────────────────────────────────────── */

/** Compact INR for dashboards/stats: ₹1.5L, ₹12K, ₹450. */
export function fmtMoney(n: number): string {
  const v = Number(n) || 0;
  if (Math.abs(v) >= 10000000) return `₹${(v / 10000000).toFixed(1)}Cr`;
  if (Math.abs(v) >= 100000)   return `₹${(v / 100000).toFixed(1)}L`;
  if (Math.abs(v) >= 1000) {
    // Keep one decimal of precision (₹1.4K), but drop it for round thousands (₹12K).
    const k = v / 1000;
    return `₹${k % 1 === 0 ? k.toFixed(0) : k.toFixed(1)}K`;
  }
  return `₹${v.toLocaleString('en-IN')}`;
}

/** Full INR with 2 decimals + Indian grouping: ₹1,23,456.00. For invoices/receipts. */
export function fmtINR(n: number): string {
  return `₹${Number(n || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/* ── Dates ───────────────────────────────────────────────────────────── */

/** Floor a date to local midnight — so day-diffs don't drift across timezones. */
function localMidnight(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

/** Short: "12 Jun". */
export function fmtDate(dateStr?: string | null): string {
  if (!dateStr) return '';
  return new Date(dateStr).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

/** Long: "12 June 2026". */
export function fmtDateLong(dateStr?: string | null): string {
  if (!dateStr) return '';
  return new Date(dateStr).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
}

/** Weekday + date: "Wed, 12 Jun". */
export function fmtDay(dateStr?: string | null): string {
  if (!dateStr) return '';
  return new Date(dateStr).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
}

/** Whole days from today until `dateStr` (negative = past). Both ends floored to local midnight. */
export function daysUntil(dateStr: string): number {
  const due = localMidnight(new Date(dateStr));
  const today = localMidnight(new Date());
  return Math.round((due.getTime() - today.getTime()) / 86400000);
}

/** Whole days `dateStr` is overdue by (negative = still in the future). */
export function daysOverdue(dateStr: string): number {
  return -daysUntil(dateStr);
}

/* ── Financial year ──────────────────────────────────────────────────── */

/** Indian FY label for a date: April–March → "2025-26". Accepts a Date or date string; defaults to today. */
export function getFinancialYear(d: Date | string = new Date()): string {
  const date = typeof d === 'string' ? new Date(d) : d;
  const y = date.getFullYear();
  const startYear = date.getMonth() >= 3 ? y : y - 1; // month 3 = April
  return `${startYear}-${String((startYear + 1) % 100).padStart(2, '0')}`;
}

/* ── File size ───────────────────────────────────────────────────────── */

export function fmtBytes(bytes?: number | null): string {
  if (bytes == null || bytes <= 0) return '—';
  const units = ['B', 'KB', 'MB', 'GB'];
  let v = bytes;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
  return `${v.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

/* ── WhatsApp ────────────────────────────────────────────────────────── */

/**
 * Normalize an Indian phone number to a bare E.164-ish digits string for wa.me
 * (no '+'). Strips non-digits and ensures the 91 country code is present.
 * "98765 43210" → "919876543210"; "+91 98765 43210" → "919876543210".
 */
export function toWaNumber(raw: string): string {
  const digits = (raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('91')) return digits;
  if (digits.length === 10) return `91${digits}`;
  return digits; // already has some country code, leave as-is
}

/** Open WhatsApp chat with a prefilled message in a new tab. */
export function openWhatsApp(mobile: string, message: string): void {
  const num = toWaNumber(mobile);
  const url = `https://wa.me/${num}?text=${encodeURIComponent(message)}`;
  window.open(url, '_blank', 'noopener,noreferrer');
}
