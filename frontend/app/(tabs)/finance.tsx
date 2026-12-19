import { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import Svg, { Circle, Path, Text as SvgText } from 'react-native-svg';
import { ArrowDownLeft, ArrowUpRight, BriefcaseBusiness, CalendarDays, CarFront, Check, ChevronRight, CircleDollarSign, Coffee, Plus, Receipt, ShoppingBag, Trash2, Wallet } from 'lucide-react-native';
import { ItemSheet } from '@/components/ItemSheet';
import { Card, IconButton, Label, Page, ScreenTitle, SectionTitle, sharedStyles, usePalette } from '@/components/ui';
import { getCountry } from '@/lib/countries';
import { createCurrencyFormatter, formatCompactCurrency } from '@/lib/currency';
import { dateFromKey, formatDateKey } from '@/lib/date';
import { cancelLocalNotification } from '@/lib/notifications';
import { PaySchedule, Transaction, useAppStore } from '@/lib/store';

type Period = '1W' | '1M' | '3M' | '1Y';
type FinanceView = 'Analytics' | 'Expenses';
type Metric = 'Income' | 'Spend';
type CashFlowBucket = { key: string; label: string; income: number; spending: number };

const periods: Period[] = ['1W', '1M', '3M', '1Y'];
const categoryColors = ['#1C1C1C', '#A8C9FF', '#FF9C82', '#C6B7FF'];

function createCashFlowBuckets(period: Period, transactions: Transaction[]): CashFlowBucket[] {
  const today = new Date();
  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const monthCount = period === '3M' ? 3 : 12;
  const firstMonth = new Date(today.getFullYear(), today.getMonth() - monthCount + 1, 1);
  const weekStart = new Date(todayStart);
  weekStart.setDate(weekStart.getDate() - 6);
  const monthWeeks = Math.ceil(new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate() / 7);
  const count = period === '1W' ? 7 : period === '1M' ? monthWeeks : monthCount;

  const buckets = Array.from({ length: count }, (_, index): CashFlowBucket => {
    let start: Date;
    let label: string;
    if (period === '1W') {
      start = new Date(weekStart);
      start.setDate(weekStart.getDate() + index);
      label = start.toLocaleDateString('en-US', { weekday: 'narrow' });
    } else if (period === '1M') {
      start = new Date(today.getFullYear(), today.getMonth(), index * 7 + 1);
      label = `W${index + 1}`;
    } else {
      start = new Date(firstMonth.getFullYear(), firstMonth.getMonth() + index, 1);
      label = period === '1Y' && index % 2 !== 0
        ? ''
        : start.toLocaleDateString('en-US', { month: 'short' });
    }
    return { key: formatDateKey(start), label, income: 0, spending: 0 };
  });

  for (const transaction of transactions) {
    if (transaction.isBill && !transaction.paid) continue;
    const parsedDate = dateFromKey(getActivityDate(transaction));
    if (Number.isNaN(parsedDate.getTime())) continue;
    const transactionDate = new Date(parsedDate.getFullYear(), parsedDate.getMonth(), parsedDate.getDate());
    if (transactionDate > todayStart) continue;

    let bucketIndex: number;
    if (period === '1W') {
      const transactionDay = Date.UTC(transactionDate.getFullYear(), transactionDate.getMonth(), transactionDate.getDate());
      const firstDay = Date.UTC(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate());
      bucketIndex = Math.round((transactionDay - firstDay) / 86_400_000);
    } else if (period === '1M') {
      if (transactionDate.getFullYear() !== today.getFullYear() || transactionDate.getMonth() !== today.getMonth()) continue;
      bucketIndex = Math.floor((transactionDate.getDate() - 1) / 7);
    } else {
      bucketIndex = (transactionDate.getFullYear() - firstMonth.getFullYear()) * 12
        + transactionDate.getMonth() - firstMonth.getMonth();
    }

    const bucket = buckets[bucketIndex];
    if (!bucket) continue;
    if (transaction.kind === 'income') bucket.income += transaction.amount;
    else bucket.spending += transaction.amount;
  }

  return buckets;
}

function formatTransactionDate(dateKey: string) {
  return dateFromKey(dateKey).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function getActivityDate(transaction: Transaction) {
  return transaction.isBill && transaction.paid ? transaction.paidAt ?? transaction.date : transaction.date;
}

function transactionIcon(transaction: Transaction) {
  if (transaction.kind === 'income') return BriefcaseBusiness;
  const category = transaction.category.toLowerCase();
  if (category.includes('food')) return Coffee;
  if (category.includes('transport')) return CarFront;
  if (category.includes('shop')) return ShoppingBag;
  return Receipt;
}

function getUpcomingPayDates(schedule: PaySchedule, todayKey: string) {
  const dates: string[] = [];
  let date = dateFromKey(schedule.nextPayDate);
  const today = dateFromKey(todayKey);
  const anchorDay = date.getDate();
  const advance = () => {
    if (schedule.frequency === 'monthly') {
      const nextMonth = new Date(date.getFullYear(), date.getMonth() + 1, 1);
      nextMonth.setDate(Math.min(anchorDay, new Date(nextMonth.getFullYear(), nextMonth.getMonth() + 1, 0).getDate()));
      date = nextMonth;
    } else {
      date.setDate(date.getDate() + (schedule.frequency === 'weekly' ? 7 : 14));
    }
  };
  let iterations = 0;
  while (date < today && iterations < 120) {
    advance();
    iterations += 1;
  }
  for (let index = 0; index < 3; index += 1) {
    dates.push(formatDateKey(date));
    advance();
  }
  return dates;
}

function SpendingChart({ buckets, currencyCode }: { buckets: CashFlowBucket[]; currencyCode: string }) {
  const c = usePalette();
  const values = buckets.map((bucket) => bucket.spending);
  const maxValue = Math.max(1, ...values);
  const points = values.map((value, index) => ({
    x: 48 + (index * 258) / Math.max(1, values.length - 1),
    y: 105 - (value / maxValue) * 78,
  }));
  const firstPoint = points[0] ?? { x: 48, y: 105 };
  const lastPoint = points[points.length - 1] ?? firstPoint;
  const linePath = points.slice(1).reduce((path, point, index) => {
    const previous = points[index];
    const midpoint = (previous.x + point.x) / 2;
    return `${path} Q ${midpoint} ${previous.y} ${point.x} ${point.y}`;
  }, `M ${firstPoint.x} ${firstPoint.y}`);
  const areaPath = `${linePath} L ${lastPoint.x} 116 L ${firstPoint.x} 116 Z`;

  return (
    <View style={[styles.spendingChart, { backgroundColor: c.accent }]}>
      <Svg width="100%" height="142" viewBox="0 0 320 142">
        {[27, 53, 79, 105].map((y, index) => (
          <Path key={y} d={`M 45 ${y} H 306`} stroke={c.text} strokeOpacity={0.18} strokeDasharray="2 4" strokeWidth={1} />
        ))}
        {[0, 1, 2, 3].map((index) => {
          const value = maxValue * (3 - index) / 3;
          return (
            <SvgText key={index} x={2} y={31 + index * 26} fill={c.text} fillOpacity={0.7} fontSize={9}>
              {formatCompactCurrency(value, currencyCode)}
            </SvgText>
          );
        })}
        <Path d={areaPath} fill={c.text} fillOpacity={0.12} />
        <Path d={linePath} fill="none" stroke={c.text} strokeWidth={2} strokeDasharray="3 4" />
        {points.length ? <Circle cx={lastPoint.x} cy={lastPoint.y} r={4} fill={c.text} stroke={c.accent} strokeWidth={2} /> : null}
      </Svg>
      <View style={styles.chartLabels}>
        {buckets.map((bucket) => <Label key={bucket.key} color={c.text} size={9} weight="bold">{bucket.label}</Label>)}
      </View>
    </View>
  );
}

function TransactionRows({ transactions, currency, onDelete }: { transactions: Transaction[]; currency: Intl.NumberFormat; onDelete: (transaction: Transaction) => void }) {
  const c = usePalette();

  return (
    <View style={[styles.transactionList, { backgroundColor: c.surface, borderColor: c.line }]}>
      {transactions.length ? transactions.map((transaction, index) => {
        const Icon = transactionIcon(transaction);
        return (
          <View key={transaction.id}>
            {index > 0 ? <View style={[styles.separator, { backgroundColor: c.line }]} /> : null}
            <View style={styles.transaction}>
              <View style={[styles.transactionIcon, { backgroundColor: c.elevated }]}><Icon size={16} color={transaction.kind === 'income' ? c.accent : c.secondary} /></View>
              <View style={{ flex: 1 }}>
                <Label size={12} weight="bold" numberOfLines={1}>{transaction.title}</Label>
                <Label size={10} color={c.secondary} style={{ marginTop: 3 }}>
                  {transaction.category} · {formatTransactionDate(getActivityDate(transaction))}{transaction.isBill ? ' · BILL' : ''}
                </Label>
              </View>
              <Label size={12} weight="bold" color={transaction.kind === 'income' ? c.accent : c.text}>
                {transaction.kind === 'income' ? '+' : '−'}{currency.format(transaction.amount)}
              </Label>
              <IconButton icon={Trash2} label={`Delete ${transaction.title}`} onPress={() => onDelete(transaction)} />
            </View>
          </View>
        );
      }) : (
        <View style={styles.noTransactions}>
          <Label size={12} weight="bold">Nothing here yet</Label>
          <Label color={c.secondary} size={10} style={{ marginTop: 4 }}>Your activity will show up here.</Label>
        </View>
      )}
    </View>
  );
}

export default function FinanceScreen() {
  const c = usePalette();
  const countryCode = useAppStore((state) => state.countryCode);
  const currencyCode = getCountry(countryCode).currency;
  const transactions = useAppStore((state) => state.transactions);
  const budgets = useAppStore((state) => state.budgets);
  const paySchedules = useAppStore((state) => state.paySchedules);
  const addBudget = useAppStore((state) => state.addBudget);
  const deleteBudget = useAppStore((state) => state.deleteBudget);
  const addPaySchedule = useAppStore((state) => state.addPaySchedule);
  const deletePaySchedule = useAppStore((state) => state.deletePaySchedule);
  const deleteTransaction = useAppStore((state) => state.deleteTransaction);
  const markBillPaid = useAppStore((state) => state.markBillPaid);
  const setTransactionNotification = useAppStore((state) => state.setTransactionNotification);
  const [view, setView] = useState<FinanceView>('Analytics');
  const [metric, setMetric] = useState<Metric>('Spend');
  const [period, setPeriod] = useState<Period>('3M');
  const [sheetKind, setSheetKind] = useState<'income' | 'expense' | null>(null);
  const [budgetFormOpen, setBudgetFormOpen] = useState(false);
  const [budgetCategory, setBudgetCategory] = useState('');
  const [budgetAmount, setBudgetAmount] = useState('');
  const [payFormOpen, setPayFormOpen] = useState(false);
  const [payTitle, setPayTitle] = useState('');
  const [payAmount, setPayAmount] = useState('');
  const [payDate, setPayDate] = useState(formatDateKey(new Date()));
  const [payFrequency, setPayFrequency] = useState<PaySchedule['frequency']>('biweekly');

  const cashFlowBuckets = useMemo(() => createCashFlowBuckets(period, transactions), [period, transactions]);
  const rangeStart = cashFlowBuckets[0]?.key ?? formatDateKey(new Date());
  const todayKey = formatDateKey(new Date());
  const currentMonthKey = todayKey.slice(0, 7);
  const periodTransactions = transactions.filter((item) => {
    const activityDate = getActivityDate(item);
    return activityDate >= rangeStart && activityDate <= todayKey;
  });
  const spendingTransactions = periodTransactions.filter((item) =>
    item.kind === 'expense' && (!item.isBill || item.paid),
  );
  const incomeTransactions = periodTransactions.filter((item) => item.kind === 'income');
  const spending = spendingTransactions.reduce((total, item) => total + item.amount, 0);
  const earnings = incomeTransactions.reduce((total, item) => total + item.amount, 0);
  const currency = createCurrencyFormatter(currencyCode);
  const wholeCurrency = createCurrencyFormatter(currencyCode, 0);

  const totalsByCategory = new Map<string, number>();
  for (const transaction of spendingTransactions) {
    totalsByCategory.set(transaction.category, (totalsByCategory.get(transaction.category) ?? 0) + transaction.amount);
  }
  const categorySpending = [...totalsByCategory]
    .map(([category, amount]) => ({ category, amount }))
    .sort((a, b) => b.amount - a.amount);
  const currentMonthExpenses = transactions.filter((item) =>
    item.kind === 'expense' &&
    (!item.isBill || item.paid) &&
    getActivityDate(item).startsWith(currentMonthKey),
  );
  const budgetSpending = new Map<string, number>();
  for (const transaction of currentMonthExpenses) {
    budgetSpending.set(transaction.category, (budgetSpending.get(transaction.category) ?? 0) + transaction.amount);
  }
  const upcomingBills = transactions
    .filter((item) => item.kind === 'expense' && item.isBill && !item.paid)
    .sort((a, b) => a.date.localeCompare(b.date));
  const analyticsBuckets = useMemo(
    () => createCashFlowBuckets('1Y', transactions).slice(-6).map((bucket) => ({
      ...bucket,
      label: dateFromKey(bucket.key).toLocaleDateString('en-US', { month: 'short' }),
    })),
    [transactions],
  );
  const analyticsStart = analyticsBuckets[0]?.key ?? rangeStart;
  const analyticsTransactions = transactions.filter((item) =>
    getActivityDate(item) >= analyticsStart &&
    getActivityDate(item) <= todayKey &&
    item.kind === (metric === 'Income' ? 'income' : 'expense') &&
    (metric === 'Income' || !item.isBill || item.paid),
  );
  const analyticsBucketTotal = analyticsBuckets.reduce(
    (total, bucket) => total + (metric === 'Income' ? bucket.income : bucket.spending),
    0,
  );
  const analyticsTotal = analyticsBucketTotal;
  const analyticsMax = Math.max(1, ...analyticsBuckets.map((bucket) => metric === 'Income' ? bucket.income : bucket.spending));
  const thisMonth = new Date().toLocaleDateString('en-US', { month: 'long' }).toUpperCase();

  const saveBudget = () => {
    const category = budgetCategory.trim();
    const amount = Number(budgetAmount);
    if (!category || !Number.isFinite(amount) || amount <= 0) {
      Alert.alert('Check your budget', 'Enter a category and a monthly amount greater than zero.');
      return;
    }
    if (budgets.some((budget) => budget.category.toLowerCase() === category.toLowerCase())) {
      Alert.alert('Budget already exists', 'There is already a monthly budget for this category.');
      return;
    }
    addBudget({ category, amount, period: 'monthly' });
    setBudgetCategory('');
    setBudgetAmount('');
    setBudgetFormOpen(false);
  };

  const completeBill = async (bill: Transaction) => {
    if (bill.notificationId) {
      try {
        await cancelLocalNotification(bill.notificationId);
        setTransactionNotification(bill.id, undefined);
      } catch (error) {
        Alert.alert('Could not mark bill paid', `Its reminder could not be cancelled: ${error instanceof Error ? error.message : String(error)}`);
        return;
      }
    }
    markBillPaid(bill.id);
  };

  const savePaySchedule = () => {
    const amount = Number(payAmount);
    const validDate = /^\d{4}-\d{2}-\d{2}$/.test(payDate)
      && !Number.isNaN(dateFromKey(payDate).getTime())
      && formatDateKey(dateFromKey(payDate)) === payDate;
    if (!payTitle.trim() || !Number.isFinite(amount) || amount <= 0 || !validDate) {
      Alert.alert('Check your pay schedule', 'Enter a name, an amount greater than zero, and a valid next payday (YYYY-MM-DD).');
      return;
    }
    addPaySchedule({ title: payTitle.trim(), amount, frequency: payFrequency, nextPayDate: payDate });
    setPayTitle('');
    setPayAmount('');
    setPayDate(todayKey);
    setPayFormOpen(false);
  };

  const confirmDeleteTransaction = (transaction: Transaction) => {
    const removeTransactions = async (includeFuture: boolean) => {
      const state = useAppStore.getState();
      const targets = state.transactions.filter((item) =>
        item.id === transaction.id ||
        (includeFuture && transaction.seriesId && item.seriesId === transaction.seriesId && item.date >= transaction.date),
      );
      const warnings: string[] = [];
      for (const item of targets) {
        if (!item.notificationId) continue;
        try {
          await cancelLocalNotification(item.notificationId);
          state.setTransactionNotification(item.id, undefined);
        } catch (error) {
          warnings.push(error instanceof Error ? error.message : String(error));
        }
      }
      if (warnings.length) {
        Alert.alert('Could not delete transaction', `Some bill alerts could not be cancelled:\n${warnings.join('\n')}`);
        return;
      }
      deleteTransaction(transaction.id, includeFuture);
    };
    if (transaction.seriesId) {
      Alert.alert('Recurring transaction', 'Remove only this entry or this and all later entries?', [
        { text: 'Keep', style: 'cancel' },
        { text: 'This entry', onPress: () => void removeTransactions(false) },
        { text: 'This and future', style: 'destructive', onPress: () => void removeTransactions(true) },
      ]);
    } else {
      Alert.alert('Delete transaction?', `Remove ${transaction.title} from your records?`, [
        { text: 'Keep', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => void removeTransactions(false) },
      ]);
    }
  };

  return (
    <Page>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <ScreenTitle title={view} action={<IconButton icon={Plus} label={metric === 'Income' && view === 'Analytics' ? 'Add income' : 'Add expense'} onPress={() => setSheetKind(metric === 'Income' && view === 'Analytics' ? 'income' : 'expense')} />} />

        <View style={[styles.viewSelector, { backgroundColor: c.surface, borderColor: c.line }]}>
          {(['Analytics', 'Expenses'] as const).map((value) => (
            <Pressable key={value} onPress={() => setView(value)} style={[styles.viewOption, view === value && { backgroundColor: c.accent }]}>
              <Label size={11} weight="bold" color={view === value ? c.accentInk : c.secondary}>{value}</Label>
            </Pressable>
          ))}
        </View>

        {view === 'Analytics' ? (
          <>
            <View style={[styles.metricSelector, { borderColor: c.line }]}>
              {(['Income', 'Spend'] as const).map((value) => (
                <Pressable key={value} onPress={() => setMetric(value)} style={[styles.metricOption, metric === value && { backgroundColor: c.accent }]}>
                  <Label size={10} weight="bold" color={metric === value ? c.accentInk : c.secondary}>{value.toUpperCase()}</Label>
                </Pressable>
              ))}
            </View>

            <Card style={styles.analyticsCard}>
              <View style={sharedStyles.spread}>
                <View style={[styles.changeIcon, { backgroundColor: c.elevated }]}>
                  {metric === 'Income' ? <ArrowUpRight size={15} color={c.accent} /> : <ArrowDownLeft size={15} color={c.accent} />}
                </View>
                <Label size={9} weight="bold" color={c.muted}>AVERAGE PER MONTH</Label>
              </View>
              <Label size={10} weight="bold" color={c.muted} style={{ marginTop: 17 }}>{metric.toUpperCase()}</Label>
              <Label size={27} weight="extra" style={{ letterSpacing: -1, marginTop: 2 }}>{wholeCurrency.format(analyticsTotal)}</Label>
              <View style={styles.analyticsBars}>
                {analyticsBuckets.map((bucket, index) => {
                  const amount = metric === 'Income' ? bucket.income : bucket.spending;
                  const isCurrentMonth = index === analyticsBuckets.length - 1;
                  return (
                    <View key={bucket.key} style={styles.analyticsBarColumn}>
                      <View style={[styles.analyticsBar, {
                        height: Math.max(5, (amount / analyticsMax) * 108),
                        backgroundColor: isCurrentMonth ? c.accent : c.elevated,
                      }]} />
                      <Label size={9} color={c.muted}>{bucket.label || ' '}</Label>
                    </View>
                  );
                })}
              </View>
              <Label size={9} color={c.secondary} style={{ marginTop: 8 }}>
                {wholeCurrency.format(analyticsBuckets.length ? analyticsBucketTotal / analyticsBuckets.length : 0)} average across the last 6 months
              </Label>
            </Card>

            <SectionTitle title={metric === 'Income' ? 'Income' : 'Spend'} action="Expenses" onAction={() => setView('Expenses')} />
            <TransactionRows transactions={analyticsTransactions} currency={currency} onDelete={confirmDeleteTransaction} />
          </>
        ) : (
          <>
            <View style={styles.totalHeader}>
              <View>
                <Label size={9} weight="bold" color={c.muted}>TOTAL SPEND</Label>
                <Label size={30} weight="extra" style={{ letterSpacing: -1, marginTop: 3 }}>{wholeCurrency.format(spending)}</Label>
              </View>
              <Label size={10} weight="bold" color={c.secondary}>{thisMonth}</Label>
            </View>

            <View style={styles.periodSelector}>
              {periods.map((value) => (
                <Pressable key={value} onPress={() => setPeriod(value)} style={[
                  styles.period,
                  { borderColor: period === value ? c.accent : c.line, backgroundColor: period === value ? c.accent : c.surface },
                ]}>
                  <Label size={9} weight="bold" color={period === value ? c.accentInk : c.secondary}>{value}</Label>
                </Pressable>
              ))}
            </View>

            <SpendingChart buckets={cashFlowBuckets} currencyCode={currencyCode} />

            <View style={styles.summaryCards}>
              <Card style={styles.summaryCard}>
                <View style={[sharedStyles.row, { gap: 5 }]}>
                  <ArrowDownLeft size={13} color={c.accent} />
                  <Label size={9} weight="bold" color={c.muted}>INCOME</Label>
                </View>
                <Label size={19} weight="extra" style={{ marginTop: 8 }}>{wholeCurrency.format(earnings)}</Label>
              </Card>
              <Card style={styles.summaryCard}>
                <View style={[sharedStyles.row, { gap: 5 }]}>
                  <CircleDollarSign size={13} color={c.accent} />
                  <Label size={9} weight="bold" color={c.muted}>TRANSACTIONS</Label>
                </View>
                <Label size={19} weight="extra" style={{ marginTop: 8 }}>{spendingTransactions.length}</Label>
              </Card>
            </View>

            <SectionTitle title="Categories" action="See analytics" onAction={() => setView('Analytics')} />
            <Card style={styles.categoryCard}>
              {categorySpending.length ? categorySpending.map((item, index) => (
                <View key={item.category} style={[styles.categoryRow, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line }]}>
                  <View style={[styles.categoryDot, { backgroundColor: categoryColors[index % categoryColors.length] }]} />
                  <Label size={11} weight="semibold" style={{ flex: 1 }}>{item.category}</Label>
                  <Label size={11} weight="bold">{currency.format(item.amount)}</Label>
                  <ChevronRight size={14} color={c.muted} />
                </View>
              )) : (
                <View style={styles.noTransactions}>
                  <Label size={12} weight="bold">No expenses in this period</Label>
                  <Label size={10} color={c.secondary} style={{ marginTop: 4 }}>Add a transaction to see your breakdown.</Label>
                </View>
              )}
            </Card>

            <SectionTitle
              title="Monthly budgets"
              action={budgetFormOpen ? 'Cancel' : 'Add budget'}
              onAction={() => setBudgetFormOpen((open) => !open)}
            />
            {budgetFormOpen ? (
              <Card style={styles.formCard}>
                <Label size={10} weight="bold" color={c.muted}>CATEGORY</Label>
                <TextInput value={budgetCategory} onChangeText={setBudgetCategory} placeholder="e.g. Food & drink" placeholderTextColor={c.muted} style={[styles.formInput, { color: c.text, backgroundColor: c.elevated, borderColor: c.line }]} />
                <Label size={10} weight="bold" color={c.muted} style={{ marginTop: 10 }}>MONTHLY LIMIT</Label>
                <TextInput value={budgetAmount} onChangeText={setBudgetAmount} keyboardType="decimal-pad" placeholder="0.00" placeholderTextColor={c.muted} style={[styles.formInput, { color: c.text, backgroundColor: c.elevated, borderColor: c.line }]} />
                <Pressable accessibilityRole="button" onPress={saveBudget} style={[styles.formButton, { backgroundColor: c.accent }]}>
                  <Label size={10} weight="bold" color={c.accentInk}>Save budget</Label>
                </Pressable>
              </Card>
            ) : null}
            {budgets.length ? (
              <Card style={styles.budgetList}>
                {budgets.map((budget, index) => {
                  const spentAmount = budgetSpending.get(budget.category) ?? 0;
                  const progress = Math.min(1, spentAmount / budget.amount);
                  return (
                    <View key={budget.id} style={[styles.budgetRow, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line }]}>
                      <View style={styles.budgetHeading}>
                        <View style={{ flex: 1 }}>
                          <Label size={11} weight="bold">{budget.category}</Label>
                          <Label size={9} color={c.secondary} style={{ marginTop: 3 }}>{currency.format(spentAmount)} of {currency.format(budget.amount)} this month</Label>
                        </View>
                        <IconButton icon={Trash2} label={`Delete ${budget.category} budget`} onPress={() => deleteBudget(budget.id)} />
                      </View>
                      <View style={[styles.progressTrack, { backgroundColor: c.elevated }]}>
                        <View style={[styles.progressFill, { width: `${progress * 100}%`, backgroundColor: progress >= 1 ? c.coral : c.accent }]} />
                      </View>
                    </View>
                  );
                })}
              </Card>
            ) : !budgetFormOpen ? (
              <Card style={styles.emptyFinanceCard}>
                <Wallet size={17} color={c.accent} />
                <Label size={10} weight="bold" style={{ marginTop: 8 }}>Keep spending on track</Label>
                <Label size={9} color={c.secondary} style={{ marginTop: 3, textAlign: 'center' }}>Create a monthly limit to compare your budget with recorded expenses.</Label>
              </Card>
            ) : null}

            <SectionTitle
              title="Pay schedule"
              action={payFormOpen ? 'Cancel' : 'Add payday'}
              onAction={() => setPayFormOpen((open) => !open)}
            />
            {payFormOpen ? (
              <Card style={styles.formCard}>
                <Label size={10} weight="bold" color={c.muted}>INCOME SOURCE</Label>
                <TextInput value={payTitle} onChangeText={setPayTitle} placeholder="e.g. Juniper & Co." placeholderTextColor={c.muted} style={[styles.formInput, { color: c.text, backgroundColor: c.elevated, borderColor: c.line }]} />
                <View style={styles.formFields}>
                  <View style={{ flex: 1 }}>
                    <Label size={10} weight="bold" color={c.muted}>AMOUNT</Label>
                    <TextInput value={payAmount} onChangeText={setPayAmount} keyboardType="decimal-pad" placeholder="0.00" placeholderTextColor={c.muted} style={[styles.formInput, { color: c.text, backgroundColor: c.elevated, borderColor: c.line }]} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Label size={10} weight="bold" color={c.muted}>NEXT PAYDAY</Label>
                    <TextInput value={payDate} onChangeText={setPayDate} placeholder="YYYY-MM-DD" placeholderTextColor={c.muted} style={[styles.formInput, { color: c.text, backgroundColor: c.elevated, borderColor: c.line }]} />
                  </View>
                </View>
                <View style={styles.frequencyOptions}>
                  {(['weekly', 'biweekly', 'monthly'] as const).map((frequency) => (
                    <Pressable key={frequency} onPress={() => setPayFrequency(frequency)} style={[styles.frequencyOption, { backgroundColor: frequency === payFrequency ? c.accent : c.elevated }]}>
                      <Label size={9} weight="bold" color={frequency === payFrequency ? c.accentInk : c.secondary}>{frequency === 'biweekly' ? 'Every 2 weeks' : frequency[0].toUpperCase() + frequency.slice(1)}</Label>
                    </Pressable>
                  ))}
                </View>
                <Pressable accessibilityRole="button" onPress={savePaySchedule} style={[styles.formButton, { backgroundColor: c.accent }]}>
                  <Label size={10} weight="bold" color={c.accentInk}>Save pay schedule</Label>
                </Pressable>
              </Card>
            ) : null}
            {paySchedules.length ? (
              <Card style={styles.payScheduleList}>
                {paySchedules.map((schedule, index) => (
                  <View key={schedule.id} style={[styles.payScheduleRow, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line }]}>
                    <View style={[styles.payScheduleIcon, { backgroundColor: c.elevated }]}><CalendarDays size={15} color={c.accent} /></View>
                    <View style={{ flex: 1 }}>
                      <Label size={11} weight="bold">{schedule.title}</Label>
                      <Label size={9} color={c.secondary} style={{ marginTop: 3 }}>
                        {schedule.frequency === 'biweekly' ? 'Every 2 weeks' : schedule.frequency[0].toUpperCase() + schedule.frequency.slice(1)}
                        {' · Next '}{dateFromKey(getUpcomingPayDates(schedule, todayKey)[0]).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                      </Label>
                    </View>
                    <View style={styles.payScheduleTrailing}>
                      <Label size={11} weight="bold">{currency.format(schedule.amount)}</Label>
                      <IconButton icon={Trash2} label={`Delete ${schedule.title} pay schedule`} onPress={() => deletePaySchedule(schedule.id)} />
                    </View>
                  </View>
                ))}
              </Card>
            ) : !payFormOpen ? (
              <Card style={styles.emptyFinanceCard}>
                <CalendarDays size={17} color={c.accent} />
                <Label size={10} weight="bold" style={{ marginTop: 8 }}>Know when income is coming</Label>
                <Label size={9} color={c.secondary} style={{ marginTop: 3, textAlign: 'center' }}>Add a payday to see upcoming scheduled income alongside your actual transactions.</Label>
              </Card>
            ) : null}

            <SectionTitle title="Upcoming bills" action={`${upcomingBills.length} open`} />
            {upcomingBills.length ? (
              <Card style={styles.payScheduleList}>
                {upcomingBills.map((bill, index) => (
                  <View key={bill.id} style={[styles.payScheduleRow, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line }]}>
                    <View style={[styles.payScheduleIcon, { backgroundColor: c.elevated }]}><Receipt size={15} color={c.coral} /></View>
                    <View style={{ flex: 1 }}>
                      <Label size={11} weight="bold">{bill.title}</Label>
                      <Label size={9} color={bill.date < todayKey ? c.coral : c.secondary} style={{ marginTop: 3 }}>
                        {bill.category} · {bill.date < todayKey ? 'Overdue · due ' : bill.date === todayKey ? 'Due today · ' : 'Due '}
                        {formatTransactionDate(bill.date)}
                      </Label>
                    </View>
                    <View style={styles.payScheduleTrailing}>
                      <Label size={11} weight="bold">{currency.format(bill.amount)}</Label>
                      <IconButton icon={Check} label={`Mark ${bill.title} paid`} onPress={() => void completeBill(bill)} />
                      <IconButton icon={Trash2} label={`Delete ${bill.title} bill`} onPress={() => confirmDeleteTransaction(bill)} />
                    </View>
                  </View>
                ))}
              </Card>
            ) : (
              <Card style={styles.emptyFinanceCard}>
                <Receipt size={17} color={c.coral} />
                <Label size={10} weight="bold" style={{ marginTop: 8 }}>No upcoming bill reminders</Label>
                <Label size={9} color={c.secondary} style={{ marginTop: 3, textAlign: 'center' }}>Mark an expense as a bill to see its upcoming due dates here.</Label>
              </Card>
            )}

            <SectionTitle title="Recent expenses" action="Add expense" onAction={() => setSheetKind('expense')} />
            <TransactionRows transactions={spendingTransactions} currency={currency} onDelete={confirmDeleteTransaction} />
          </>
        )}

        <View style={[styles.insight, { backgroundColor: c.surface, borderColor: c.line }]}>
          <View style={[styles.insightIcon, { backgroundColor: c.elevated }]}><ArrowUpRight size={16} color={c.accent} /></View>
          <View style={{ flex: 1 }}>
            <Label size={11} weight="bold">A clearer picture, over time</Label>
            <Label color={c.secondary} size={10} style={{ marginTop: 3, lineHeight: 16 }}>Add transactions as you go to make your trends more useful.</Label>
          </View>
          <ChevronRight size={15} color={c.muted} />
        </View>
      </ScrollView>
      {sheetKind ? <ItemSheet visible kind={sheetKind} onClose={() => setSheetKind(null)} /> : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 21, paddingTop: 22, paddingBottom: 35 },
  viewSelector: { flexDirection: 'row', borderWidth: 1, borderRadius: 22, padding: 4, marginBottom: 18 },
  viewOption: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 35, borderRadius: 18 },
  metricSelector: { flexDirection: 'row', borderWidth: 1, borderRadius: 20, padding: 3, marginBottom: 10 },
  metricOption: { flex: 1, minHeight: 30, alignItems: 'center', justifyContent: 'center', borderRadius: 17 },
  analyticsCard: { padding: 13 },
  changeIcon: { height: 28, width: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  analyticsBars: { height: 130, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 6, marginTop: 15 },
  analyticsBarColumn: { flex: 1, height: '100%', alignItems: 'center', justifyContent: 'flex-end', gap: 6 },
  analyticsBar: { width: '100%', maxWidth: 43, borderRadius: 10 },
  totalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 4, marginBottom: 15 },
  periodSelector: { flexDirection: 'row', gap: 7, marginBottom: 12 },
  period: { minWidth: 43, alignItems: 'center', paddingHorizontal: 10, paddingVertical: 7, borderWidth: 1, borderRadius: 20 },
  spendingChart: { borderRadius: 22, paddingHorizontal: 10, paddingTop: 10, paddingBottom: 12 },
  chartLabels: { flexDirection: 'row', justifyContent: 'space-between', marginLeft: 38, marginRight: 4, marginTop: -4 },
  summaryCards: { flexDirection: 'row', gap: 9, marginTop: 10 },
  summaryCard: { flex: 1, padding: 13, minHeight: 91 },
  categoryCard: { paddingHorizontal: 13, paddingVertical: 3 },
  categoryRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 9 },
  categoryDot: { height: 8, width: 8, borderRadius: 4 },
  formCard: { width: '100%', maxWidth: '100%', minWidth: 0, padding: 14, marginBottom: 10 },
  formInput: { width: '100%', maxWidth: '100%', minWidth: 0, minHeight: 40, borderWidth: 1, borderRadius: 12, paddingHorizontal: 11, marginTop: 6, fontFamily: 'Manrope_500Medium', fontSize: 12 },
  formFields: { flexDirection: 'row', gap: 9, marginTop: 10, width: '100%', minWidth: 0 },
  frequencyOptions: { flexDirection: 'row', gap: 6, marginTop: 12 },
  frequencyOption: { flex: 1, minHeight: 33, justifyContent: 'center', alignItems: 'center', borderRadius: 11, paddingHorizontal: 5 },
  formButton: { minHeight: 39, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginTop: 12 },
  budgetList: { paddingHorizontal: 13, paddingVertical: 2 },
  budgetRow: { paddingVertical: 12, gap: 9 },
  budgetHeading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  progressTrack: { height: 6, borderRadius: 3, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 3 },
  payScheduleList: { paddingHorizontal: 13, paddingVertical: 2 },
  payScheduleRow: { minHeight: 62, flexDirection: 'row', alignItems: 'center', gap: 9 },
  payScheduleIcon: { width: 34, height: 34, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  payScheduleTrailing: { alignItems: 'flex-end', gap: 3 },
  emptyFinanceCard: { alignItems: 'center', paddingHorizontal: 20, paddingVertical: 19, marginBottom: 10 },
  transactionList: { borderWidth: 1, borderRadius: 20, paddingHorizontal: 13 },
  transaction: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 13 },
  transactionIcon: { height: 36, width: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  separator: { height: StyleSheet.hairlineWidth, marginLeft: 46 },
  noTransactions: { alignItems: 'center', paddingVertical: 27 },
  insight: { flexDirection: 'row', alignItems: 'center', gap: 11, marginTop: 18, marginBottom: 12, padding: 14, borderRadius: 20, borderWidth: 1 },
  insightIcon: { height: 35, width: 35, alignItems: 'center', justifyContent: 'center', borderRadius: 12 },
});
