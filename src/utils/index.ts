// ============================================================
// Utility Functions
// ============================================================

import { format, formatDistanceToNow } from 'date-fns';

// --- Date Formatting ---
export function formatDate(date: string | null | undefined): string {
  if (!date) return '—';
  try {
    return format(new Date(date), 'dd MMM yyyy');
  } catch { return date; }
}

export function formatDateShort(date: string | null | undefined): string {
  if (!date) return '—';
  try {
    return format(new Date(date), 'dd MMM');
  } catch { return date; }
}

export function formatRelative(date: string | null | undefined): string {
  if (!date) return '—';
  try {
    return formatDistanceToNow(new Date(date), { addSuffix: true });
  } catch { return date; }
}

// --- Status Helpers ---
export function getHealthDotClass(health: string): string {
  const map: Record<string, string> = {
    healthy: 'health-healthy',
    delayed: 'health-delayed',
    failed: 'health-failed',
    manual_only: 'health-manual',
  };
  return map[health] || 'health-manual';
}

// --- Misc ---
export function initials(name: string | undefined): string {
  return name ? name.split(' ').map(word => word[0]).join('').toUpperCase().slice(0, 2) : '??';
}

export function formatCurrency(amount: number | null | undefined, currency?: string | null): string {
  if (amount === null || amount === undefined) return '—';
  const curr = currency || 'INR';
  try {
    return new Intl.NumberFormat('en-IN', { style: 'currency', currency: curr, maximumFractionDigits: 0 }).format(amount);
  } catch {
    return `${curr} ${amount}`;
  }
}
