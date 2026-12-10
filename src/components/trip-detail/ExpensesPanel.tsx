import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import type { Expense } from '@/lib/expenses-api';
import type { SupportedCurrency } from '@/lib/exchange-rates';
import type { TripMemberWithProfile } from '@/lib/trips';
import type { ThemeMode } from '@/lib/theme';
import { EDITORIAL_COLORS } from '@/lib/theme';
import { ExpenseList } from '@/components/ExpenseList';
import { BudgetDashboard } from '@/components/BudgetDashboard';
import { useSettlementRecords } from '../../hooks/useSettlementRecords';

type Props = {
  tripId: string;
  userId?: string;
  expenses: Expense[];
  members: TripMemberWithProfile[];
  rates: Partial<Record<SupportedCurrency, number>>;
  rateLabel: string;
  themeMode: ThemeMode;
  onEdit: (expense: Expense) => void;
  onDelete: (expense: Expense) => Promise<void>;
  onExpenseSettled?: () => void | Promise<void>;
  onAdd: () => void;
  focusedExpenseId?: string | null;
  focusRequest?: number;
};

export function ExpensesPanel({ tripId, userId, expenses, members, rates, rateLabel, themeMode, onEdit, onDelete, onExpenseSettled, onAdd, focusedExpenseId, focusRequest }: Props) {
  const history = useSettlementRecords(tripId, userId);
  async function handleExpenseSettled() {
    await history.reload();
    await onExpenseSettled?.();
  }

  return <ScrollView contentContainerStyle={styles.panel}>
    <BudgetDashboard tripId={tripId} userId={userId} expenses={expenses} members={members} rates={rates} rateLabel={rateLabel} themeMode={themeMode} settlementState={history} />
    <ExpenseList tripId={tripId} userId={userId} themeMode={themeMode} expenses={expenses} members={members} rates={rates} rateLabel={rateLabel} onEdit={onEdit} onDelete={onDelete} onExpenseSettled={handleExpenseSettled} focusedExpenseId={focusedExpenseId} focusRequest={focusRequest} settlementState={history} />
    <Pressable style={styles.primary} onPress={onAdd}><Text style={styles.buttonText}>新增費用</Text></Pressable>
  </ScrollView>;
}

const styles = StyleSheet.create({
  panel: { width: '100%', paddingBottom: 112, paddingTop: 5, gap: 8, boxSizing: 'border-box' },
  primary: { alignSelf: 'stretch', minHeight: 50, justifyContent: 'center', alignItems: 'center', backgroundColor: EDITORIAL_COLORS.terracotta, borderRadius: 16, paddingHorizontal: 20, paddingVertical: 12, marginTop: 10, boxShadow: '0px 5px 15px rgba(164,95,60,0.17)' },
  buttonText: { color: EDITORIAL_COLORS.paper, fontWeight: '800' },
});
