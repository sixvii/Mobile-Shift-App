export function formatDateKey(date: Date) {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function dateFromKey(key: string) {
  return new Date(`${key}T12:00:00`);
}

export function shiftDateKey(date: Date, offset: number) {
  const next = new Date(date);
  next.setDate(next.getDate() + offset);
  return formatDateKey(next);
}
