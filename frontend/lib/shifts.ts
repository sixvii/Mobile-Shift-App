import { shiftDateKey, dateFromKey } from './date';

export type ShiftRepeat = 'none' | 'daily' | 'weekly' | 'biweekly' | 'rotation';

export function getShiftRepeatDates(startDate: string, repeat: ShiftRepeat, count: number) {
  const occurrenceCount = Math.max(1, Math.min(count, 24));
  if (repeat === 'none') return [startDate];

  const intervalDays = repeat === 'daily' ? 1 : repeat === 'weekly' ? 7 : repeat === 'biweekly' ? 14 : 4;
  const total = repeat === 'rotation' ? occurrenceCount * 2 : occurrenceCount;
  return Array.from({ length: total }, (_, index) => {
    const offset = repeat === 'rotation'
      ? Math.floor(index / 2) * intervalDays + (index % 2)
      : index * intervalDays;
    return shiftDateKey(dateFromKey(startDate), offset);
  });
}

export function getShiftDurationMinutes(start: string, end: string) {
  const [startHour, startMinute] = start.split(':').map(Number);
  const [endHour, endMinute] = end.split(':').map(Number);
  const startMinutes = startHour * 60 + startMinute;
  const endMinutes = endHour * 60 + endMinute;
  return endMinutes > startMinutes ? endMinutes - startMinutes : endMinutes + 1_440 - startMinutes;
}

export function getPaidShiftMinutes(start: string, end: string, breakMinutes: number) {
  return Math.max(0, getShiftDurationMinutes(start, end) - breakMinutes);
}
