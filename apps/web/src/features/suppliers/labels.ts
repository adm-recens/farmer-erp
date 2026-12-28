export function monthLabel(month: string): string {
  const [year, value] = month.split('-');
  const date = new Date(Number(year), Number(value) - 1, 1);
  return date.toLocaleString('en-IN', { month: 'short', year: 'numeric' });
}

export function dayLabel(iso: string): string {
  const date = new Date(`${iso}T00:00:00`);
  return date.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: '2-digit' });
}

export function voucherLabel(iso: string): string {
  return dayLabel(iso);
}

export const DAY = 86_400_000;

export function toTime(iso: string): number {
  return new Date(`${iso}T00:00:00`).getTime();
}

export function toIso(ms: number): string {
  const date = new Date(ms);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
