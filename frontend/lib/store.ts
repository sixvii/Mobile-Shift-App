import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import Storage from './storage';
import { dateFromKey, formatDateKey, shiftDateKey } from './date';
import { getShiftRepeatDates, type ShiftRepeat } from './shifts';
import { countries, getDefaultCountry, type CountryCode } from './countries';
import { accountApi } from './api';

export type { ShiftRepeat } from './shifts';

export type ShiftStatus = 'upcoming' | 'live' | 'on-break' | 'completed';
export type Shift = {
  id: string;
  seriesId?: string;
  repeat?: ShiftRepeat;
  title: string;
  employer: string;
  date: string;
  start: string;
  end: string;
  color: string;
  status: ShiftStatus;
  breakMinutes: number;
  hourlyRate: number;
  notificationId?: string;
};
export type TimeEntry = {
  id: string;
  shiftId: string;
  clockInAt: string;
  clockOutAt?: string;
  breakStartedAt?: string;
  breakMinutes: number;
};
export type Job = {
  id: string;
  title: string;
  employer: string;
  payType: 'hourly' | 'annual';
  payRate: number;
  location: string;
  color: string;
};
export type Transaction = {
  id: string;
  seriesId?: string;
  repeat?: 'none' | 'weekly' | 'monthly';
  isBill?: boolean;
  paid?: boolean;
  paidAt?: string;
  notificationId?: string;
  title: string;
  category: string;
  amount: number;
  date: string;
  kind: 'income' | 'expense';
};
export type ReminderRepeat = 'none' | 'daily' | 'weekly' | 'monthly';
export type Reminder = {
  id: string;
  title: string;
  time: string;
  done: boolean;
  dueAt?: string;
  repeat?: ReminderRepeat;
  notificationId?: string;
};
export type Budget = { id: string; category: string; amount: number; period: 'monthly' };
export type PaySchedule = {
  id: string;
  title: string;
  amount: number;
  frequency: 'weekly' | 'biweekly' | 'monthly';
  nextPayDate: string;
};
export type LocalProfile = { name: string; email: string };
export type Appointment = {
  id: string;
  title: string;
  provider: string;
  category: string;
  date: string;
  start: string;
  durationMinutes: number;
  color: string;
  notificationId?: string;
};
export type RecordItem = {
  id: string;
  title: string;
  category: string;
  updated: string;
  uri?: string;
  mimeType?: string;
  size?: number;
};
export type NewItem =
  | { kind: 'shift'; title: string; detail: string; date: string; start: string; end: string; amount?: number; breakMinutes?: number; repeat?: ShiftRepeat; repeatCount?: number }
  | { kind: 'income' | 'expense'; title: string; detail: string; amount: number; date?: string; repeat?: 'none' | 'weekly' | 'monthly'; repeatCount?: number; isBill?: boolean }
  | { kind: 'reminder'; title: string; detail: string; dueAt?: string; repeat?: ReminderRepeat }
  | { kind: 'record'; title: string; detail: string };

const today = new Date();
const dayKey = (offset: number) => shiftDateKey(today, offset);
const defaultCountry = getDefaultCountry();

function getTransactionDates(startDate: string, repeat: 'none' | 'weekly' | 'monthly', count: number) {
  const occurrenceCount = repeat === 'none' ? 1 : Math.max(1, Math.min(count, 24));
  return Array.from({ length: occurrenceCount }, (_, index) => {
    if (repeat === 'weekly') return shiftDateKey(dateFromKey(startDate), index * 7);
    if (repeat === 'monthly') {
      const start = dateFromKey(startDate);
      const month = new Date(start.getFullYear(), start.getMonth() + index, 1);
      const lastDay = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
      month.setDate(Math.min(start.getDate(), lastDay));
      return formatDateKey(month);
    }
    return startDate;
  });
}

type AppState = {
  theme: 'dark' | 'light';
  countryCode: CountryCode;
  hasHydrated: boolean;
  storageError: string | null;
  authToken: string | null;
  syncStatus: 'idle' | 'syncing' | 'synced' | 'error';
  syncError: string | null;
  syncVersion: number;
  onboardingComplete: boolean;
  profile: LocalProfile | null;
  notificationsEnabled: boolean;
  shifts: Shift[];
  timeEntries: TimeEntry[];
  jobs: Job[];
  transactions: Transaction[];
  budgets: Budget[];
  paySchedules: PaySchedule[];
  reminders: Reminder[];
  appointments: Appointment[];
  records: RecordItem[];
  toggleTheme: () => void;
  setCountry: (countryCode: CountryCode) => void;
  setHydrated: (hydrated: boolean) => void;
  setStorageError: (message: string | null) => void;
  setAuthToken: (token: string | null) => void;
  syncNow: () => Promise<void>;
  pullRemoteState: () => Promise<void>;
  setNotificationsEnabled: (enabled: boolean) => void;
  completeOnboarding: (profile: LocalProfile) => void;
  signOut: () => void;
  addItem: (item: NewItem) => string;
  addJob: (job: Omit<Job, 'id'>) => void;
  updateJob: (id: string, job: Omit<Job, 'id'>) => void;
  deleteJob: (id: string) => void;
  updateShift: (id: string, changes: Pick<Shift, 'title' | 'employer' | 'date' | 'start' | 'end' | 'hourlyRate' | 'breakMinutes'>, applyToSeries?: boolean) => void;
  deleteShift: (id: string, applyToSeries?: boolean) => void;
  setShiftNotification: (id: string, notificationId: string | undefined) => void;
  clockIn: (id: string) => void;
  clockOut: (id: string) => void;
  startBreak: (id: string) => void;
  endBreak: (id: string) => void;
  addBudget: (budget: Omit<Budget, 'id'>) => void;
  deleteBudget: (id: string) => void;
  addPaySchedule: (schedule: Omit<PaySchedule, 'id'>) => void;
  deletePaySchedule: (id: string) => void;
  setReminderNotification: (id: string, notificationId: string | undefined) => void;
  setAppointmentNotification: (id: string, notificationId: string | undefined) => void;
  setTransactionNotification: (id: string, notificationId: string | undefined) => void;
  markBillPaid: (id: string) => void;
  deleteTransaction: (id: string, applyToSeries?: boolean) => void;
  addRecord: (record: Omit<RecordItem, 'id' | 'updated'>) => void;
  deleteRecord: (id: string) => void;
  completeReminder: (id: string) => void;
  deleteReminder: (id: string) => void;
  addAppointment: (appointment: Omit<Appointment, 'id'>) => string;
  updateAppointment: (id: string, appointment: Omit<Appointment, 'id'>) => void;
  cancelAppointment: (id: string) => void;
};

export const useAppStore = create<AppState>()(persist((set) => ({
  theme: 'dark',
  countryCode: defaultCountry.code,
  hasHydrated: false,
  storageError: null,
  authToken: null,
  syncStatus: 'idle',
  syncError: null,
  syncVersion: 1,
  onboardingComplete: false,
  profile: null,
  notificationsEnabled: false,
  shifts: [
    { id: 's1', title: 'Morning shift', employer: 'Juniper & Co.', date: dayKey(0), start: '09:00', end: '17:00', color: '#1C1C1C', status: 'upcoming', breakMinutes: 30, hourlyRate: 24 },
    { id: 's2', title: 'Evening cover', employer: 'Juniper & Co.', date: dayKey(1), start: '14:00', end: '22:00', color: '#A8C9FF', status: 'upcoming', breakMinutes: 30, hourlyRate: 24 },
    { id: 's3', title: 'Studio project', employer: 'Northstar Studio', date: dayKey(2), start: '10:00', end: '15:00', color: '#C6B7FF', status: 'upcoming', breakMinutes: 0, hourlyRate: 42 },
    { id: 's4', title: 'Morning shift', employer: 'Juniper & Co.', date: dayKey(3), start: '08:00', end: '16:00', color: '#1C1C1C', status: 'upcoming', breakMinutes: 30, hourlyRate: 24 },
    { id: 's5', title: 'Weekend shift', employer: 'Juniper & Co.', date: dayKey(5), start: '11:00', end: '19:00', color: '#1C1C1C', status: 'upcoming', breakMinutes: 30, hourlyRate: 24 },
  ],
  timeEntries: [],
  jobs: [
    { id: 'j1', title: 'Cafe associate', employer: 'Juniper & Co.', payType: 'hourly', payRate: 24, location: 'Downtown', color: '#1C1C1C' },
    { id: 'j2', title: 'Freelance designer', employer: 'Northstar Studio', payType: 'hourly', payRate: 42, location: 'Remote', color: '#C6B7FF' },
  ],
  transactions: [
    { id: 't1', title: 'Juniper & Co.', category: 'Paycheck · Income', amount: 864, date: dayKey(0), kind: 'income' },
    { id: 't2', title: 'Weekly groceries', category: 'Food & drink', amount: 68.45, date: dayKey(0), kind: 'expense' },
    { id: 't3', title: 'Northstar Studio', category: 'Freelance · Income', amount: 420, date: dayKey(-2), kind: 'income' },
    { id: 't4', title: 'Monthly transit pass', category: 'Transport', amount: 42, date: dayKey(-4), kind: 'expense' },
  ],
  budgets: [],
  paySchedules: [],
  reminders: [
    { id: 'r1', title: 'Pick up prescription', time: 'Today · 6:30 PM', done: false },
    { id: 'r2', title: 'Send Northstar invoice', time: 'Tomorrow · 9:00 AM', done: false },
  ],
  appointments: [
    { id: 'a1', title: 'Annual check-in', provider: 'Dr. Taylor Morgan', category: 'Personal', date: dayKey(0), start: '10:00', durationMinutes: 30, color: '#1C1C1C' },
    { id: 'a2', title: 'Project review', provider: 'Northstar Studio', category: 'Work', date: dayKey(0), start: '14:00', durationMinutes: 30, color: '#A8C9FF' },
  ],
  records: [
    { id: 'd1', title: 'Juniper employment contract', category: 'Employment', updated: 'Added Nov 12' },
    { id: 'd2', title: 'Food safety certificate', category: 'Certificates', updated: 'Added Oct 28' },
    { id: 'd3', title: 'November payslip', category: 'Payslips', updated: 'Added Dec 01' },
  ],
  toggleTheme: () => set((state) => ({ theme: state.theme === 'dark' ? 'light' : 'dark' })),
  setCountry: (countryCode) => set({ countryCode }),
  setHydrated: (hasHydrated) => set({ hasHydrated }),
  setStorageError: (storageError) => set({ storageError }),
  setAuthToken: (authToken) => set({ authToken }),
  setNotificationsEnabled: (notificationsEnabled) => set({ notificationsEnabled }),
  completeOnboarding: (profile) => set({ profile, onboardingComplete: true }),
  signOut: () => set({ profile: null, onboardingComplete: false }),
  pullRemoteState: async () => {
    const token = useAppStore.getState().authToken;
    if (!token) return;
    set({ syncStatus: 'syncing', syncError: null });
    try {
      const { data, version } = await accountApi.getData(token);
      if (Object.keys(data).length) {
        set({
          ...data,
          syncVersion: version,
          syncStatus: 'synced',
          syncError: null,
        } as Partial<AppState>);
      } else {
        set({ syncStatus: 'synced', syncError: null, syncVersion: version });
      }
    } catch (error) {
      set({ syncStatus: 'error', syncError: error instanceof Error ? error.message : String(error) });
    }
  },
  syncNow: async () => {
    const state = useAppStore.getState();
    if (!state.authToken) return;
    set({ syncStatus: 'syncing', syncError: null });
    try {
      const result = await accountApi.putData(state.authToken, {
        theme: state.theme,
        countryCode: state.countryCode,
        onboardingComplete: state.onboardingComplete,
        profile: state.profile,
        notificationsEnabled: state.notificationsEnabled,
        shifts: state.shifts,
        timeEntries: state.timeEntries,
        jobs: state.jobs,
        transactions: state.transactions,
        budgets: state.budgets,
        paySchedules: state.paySchedules,
        reminders: state.reminders,
        appointments: state.appointments,
        records: state.records,
      }, state.syncVersion);
      set({ syncStatus: 'synced', syncError: null, syncVersion: result.version });
    } catch (error) {
      set({ syncStatus: 'error', syncError: error instanceof Error ? error.message : String(error) });
    }
  },
  addItem: (item) => {
    const id = `${Date.now()}`;
    set((state) => {
      if (item.kind === 'shift') {
        const seriesId = item.repeat && item.repeat !== 'none' ? id : undefined;
        const repeat = item.repeat ?? 'none';
        const dates = getShiftRepeatDates(item.date || formatDateKey(new Date()), repeat, item.repeatCount ?? 8);
        const occurrences: Shift[] = dates.map((date, index) => ({
            id: index === 0 ? id : `${id}-${index}`,
            ...(seriesId ? { seriesId } : {}),
            repeat,
            title: item.title,
            employer: item.detail || 'Independent',
            date,
            start: item.start,
            end: item.end,
            color: '#A8C9FF',
            status: 'upcoming',
            breakMinutes: item.breakMinutes ?? 30,
            hourlyRate: item.amount ?? 24,
          }));
        return {
          shifts: [...state.shifts, ...occurrences],
        };
      }
      if (item.kind === 'income' || item.kind === 'expense') {
        const date = item.date || formatDateKey(new Date());
        const repeat = item.repeat ?? 'none';
        const seriesId = repeat === 'none' ? undefined : id;
        const transactions: Transaction[] = getTransactionDates(date, repeat, item.repeatCount ?? 12).map((transactionDate, index) => ({
          id: index === 0 ? id : `${id}-${index}`,
          ...(seriesId ? { seriesId } : {}),
          repeat,
          isBill: item.isBill ?? false,
          paid: false,
          title: item.title,
          category: item.detail || (item.kind === 'income' ? 'Other income' : 'Other'),
          amount: item.amount,
          date: transactionDate,
          kind: item.kind,
        }));
        return {
          transactions: [...transactions, ...state.transactions],
        };
      }
      if (item.kind === 'reminder') {
        return { reminders: [...state.reminders, { id, title: item.title, time: item.detail || 'Today', done: false, dueAt: item.dueAt, repeat: item.repeat ?? 'none' }] };
      }
      return { records: [...state.records, { id, title: item.title, category: item.detail || 'Personal', updated: 'Added just now' }] };
    });
    return id;
  },
  addJob: (job) => set((state) => ({
    jobs: [...state.jobs, { ...job, id: `${Date.now()}` }],
  })),
  updateJob: (id, job) => set((state) => ({
    jobs: state.jobs.map((item) => item.id === id ? { ...item, ...job } : item),
  })),
  deleteJob: (id) => set((state) => ({
    jobs: state.jobs.filter((job) => job.id !== id),
  })),
  updateShift: (id, changes, applyToSeries = false) => set((state) => {
    const target = state.shifts.find((shift) => shift.id === id);
    if (!target) return state;
    const dayOffset = Math.round(
      (dateFromKey(changes.date).getTime() - dateFromKey(target.date).getTime()) / 86_400_000,
    );
    return {
      shifts: state.shifts.map((shift) => {
        const matches = shift.id === id || (
          applyToSeries &&
          target.seriesId !== undefined &&
          shift.seriesId === target.seriesId &&
          shift.date >= target.date
        );
        if (!matches) return shift;
        const movedDate = shift.id === id || applyToSeries
          ? shiftDateKey(dateFromKey(shift.date), dayOffset)
          : shift.date;
        return { ...shift, ...changes, date: movedDate };
      }),
    };
  }),
  deleteShift: (id, applyToSeries = false) => set((state) => {
    const target = state.shifts.find((shift) => shift.id === id);
    return {
      shifts: state.shifts.filter((shift) => shift.id !== id && !(
        applyToSeries &&
        target?.seriesId !== undefined &&
        shift.seriesId === target.seriesId &&
        shift.date >= target.date
      )),
    };
  }),
  setShiftNotification: (id, notificationId) => set((state) => ({
    shifts: state.shifts.map((shift) => shift.id === id ? { ...shift, notificationId } : shift),
  })),
  clockIn: (id) => set((state) => {
    if (state.timeEntries.some((entry) => !entry.clockOutAt && entry.shiftId !== id)) return state;
    return {
      shifts: state.shifts.map((shift) => shift.id === id ? { ...shift, status: 'live' } : shift),
      timeEntries: state.timeEntries.some((entry) => entry.shiftId === id && !entry.clockOutAt)
        ? state.timeEntries
        : [...state.timeEntries, { id: `${id}-${Date.now()}`, shiftId: id, clockInAt: new Date().toISOString(), breakMinutes: 0 }],
    };
  }),
  clockOut: (id) => set((state) => {
    const now = new Date();
    const activeEntry = [...state.timeEntries].reverse().find((entry) => entry.shiftId === id && !entry.clockOutAt);
    return {
      shifts: state.shifts.map((shift) => shift.id === id ? { ...shift, status: 'completed' } : shift),
      timeEntries: activeEntry ? state.timeEntries.map((entry) => entry.id === activeEntry.id ? {
        ...entry,
        clockOutAt: now.toISOString(),
        breakMinutes: entry.breakMinutes + (entry.breakStartedAt ? Math.max(0, Math.round((now.getTime() - new Date(entry.breakStartedAt).getTime()) / 60_000)) : 0),
        breakStartedAt: undefined,
      } : entry) : state.timeEntries,
    };
  }),
  startBreak: (id) => set((state) => {
    const now = new Date().toISOString();
    const entry = [...state.timeEntries].reverse().find((item) => item.shiftId === id && !item.clockOutAt);
    if (!entry || entry.breakStartedAt) return state;
    return {
      shifts: state.shifts.map((shift) => shift.id === id ? { ...shift, status: 'on-break' } : shift),
      timeEntries: state.timeEntries.map((item) => item.id === entry.id ? { ...item, breakStartedAt: now } : item),
    };
  }),
  endBreak: (id) => set((state) => {
    const now = new Date();
    const entry = [...state.timeEntries].reverse().find((item) => item.shiftId === id && !item.clockOutAt && item.breakStartedAt);
    if (!entry?.breakStartedAt) return state;
    return {
      shifts: state.shifts.map((shift) => shift.id === id ? { ...shift, status: 'live' } : shift),
      timeEntries: state.timeEntries.map((item) => item.id === entry.id ? {
        ...item,
        breakStartedAt: undefined,
        breakMinutes: item.breakMinutes + Math.max(0, Math.round((now.getTime() - new Date(item.breakStartedAt!).getTime()) / 60_000)),
      } : item),
    };
  }),
  addBudget: (budget) => set((state) => ({
    budgets: [...state.budgets, { ...budget, id: `${Date.now()}` }],
  })),
  deleteBudget: (id) => set((state) => ({ budgets: state.budgets.filter((budget) => budget.id !== id) })),
  addPaySchedule: (schedule) => set((state) => ({
    paySchedules: [...state.paySchedules, { ...schedule, id: `${Date.now()}` }],
  })),
  deletePaySchedule: (id) => set((state) => ({ paySchedules: state.paySchedules.filter((schedule) => schedule.id !== id) })),
  setReminderNotification: (id, notificationId) => set((state) => ({
    reminders: state.reminders.map((reminder) => reminder.id === id ? { ...reminder, notificationId } : reminder),
  })),
  setAppointmentNotification: (id, notificationId) => set((state) => ({
    appointments: state.appointments.map((appointment) => appointment.id === id ? { ...appointment, notificationId } : appointment),
  })),
  setTransactionNotification: (id, notificationId) => set((state) => ({
    transactions: state.transactions.map((transaction) => transaction.id === id ? { ...transaction, notificationId } : transaction),
  })),
  markBillPaid: (id) => set((state) => ({
    transactions: state.transactions.map((transaction) =>
      transaction.id === id && transaction.isBill
        ? { ...transaction, paid: true, paidAt: formatDateKey(new Date()) }
        : transaction,
    ),
  })),
  deleteTransaction: (id, applyToSeries = false) => set((state) => {
    const target = state.transactions.find((transaction) => transaction.id === id);
    return {
      transactions: state.transactions.filter((transaction) => transaction.id !== id && !(
        applyToSeries &&
        target?.seriesId !== undefined &&
        transaction.seriesId === target.seriesId &&
        transaction.date >= target.date
      )),
    };
  }),
  addRecord: (record) => set((state) => ({
    records: [{ ...record, id: `${Date.now()}`, updated: 'Added just now' }, ...state.records],
  })),
  deleteRecord: (id) => set((state) => ({
    records: state.records.filter((record) => record.id !== id),
  })),
  completeReminder: (id) => set((state) => ({
    reminders: state.reminders.map((reminder) => reminder.id === id ? { ...reminder, done: !reminder.done } : reminder),
  })),
  deleteReminder: (id) => set((state) => ({
    reminders: state.reminders.filter((reminder) => reminder.id !== id),
  })),
  addAppointment: (appointment) => {
    const id = `${Date.now()}`;
    set((state) => ({ appointments: [...state.appointments, { ...appointment, id }] }));
    return id;
  },
  updateAppointment: (id, appointment) => set((state) => ({
    appointments: state.appointments.map((item) => item.id === id ? { ...appointment, id } : item),
  })),
  cancelAppointment: (id) => set((state) => ({
    appointments: state.appointments.filter((appointment) => appointment.id !== id),
  })),
}), {
  name: 'shiftly-local-state',
  version: 2,
  storage: createJSONStorage(() => Storage),
  migrate: (persistedState, version) => {
    if (!persistedState || typeof persistedState !== 'object') return persistedState as AppState;
    const state = persistedState as Partial<AppState>;
    const countryCode = countries.find((country) => country.code === state.countryCode)?.code ?? defaultCountry.code;
    if (version >= 1) return { ...state, countryCode } as AppState;
    const oldAccent = '#C8F169';
    const newAccent = '#1C1C1C';
    return {
      ...state,
      countryCode,
      ...(state.shifts ? { shifts: state.shifts.map((shift) => shift.color.toUpperCase() === oldAccent ? { ...shift, color: newAccent } : shift) } : {}),
      ...(state.jobs ? { jobs: state.jobs.map((job) => job.color.toUpperCase() === oldAccent ? { ...job, color: newAccent } : job) } : {}),
      ...(state.appointments ? { appointments: state.appointments.map((appointment) => appointment.color.toUpperCase() === oldAccent ? { ...appointment, color: newAccent } : appointment) } : {}),
    } as AppState;
  },
  partialize: (state) => ({
    theme: state.theme,
    countryCode: state.countryCode,
    onboardingComplete: state.onboardingComplete,
    profile: state.profile,
    notificationsEnabled: state.notificationsEnabled,
    shifts: state.shifts,
    timeEntries: state.timeEntries,
    jobs: state.jobs,
    transactions: state.transactions,
    budgets: state.budgets,
    paySchedules: state.paySchedules,
    reminders: state.reminders,
    appointments: state.appointments,
    records: state.records,
    syncVersion: state.syncVersion,
  }),
  onRehydrateStorage: () => (state, error) => {
    if (error) state?.setStorageError(error instanceof Error ? error.message : String(error));
    state?.setHydrated(true);
  },
}));

let syncTimer: ReturnType<typeof setTimeout> | null = null;
let lastSyncedSnapshot = '';

useAppStore.subscribe((state, previous) => {
  if (!state.authToken || state.authToken === previous.authToken && state.syncStatus === 'syncing') return;
  const snapshot = JSON.stringify({
    theme: state.theme,
    countryCode: state.countryCode,
    onboardingComplete: state.onboardingComplete,
    profile: state.profile,
    notificationsEnabled: state.notificationsEnabled,
    shifts: state.shifts,
    timeEntries: state.timeEntries,
    jobs: state.jobs,
    transactions: state.transactions,
    budgets: state.budgets,
    paySchedules: state.paySchedules,
    reminders: state.reminders,
    appointments: state.appointments,
    records: state.records,
  });
  if (snapshot === lastSyncedSnapshot) return;
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    lastSyncedSnapshot = snapshot;
    void state.syncNow();
  }, 900);
});
