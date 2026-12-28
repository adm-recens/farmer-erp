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
