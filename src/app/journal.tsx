import React, { useState } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { TripModuleLayout, type TripModuleContext } from '@/components/TripModuleLayout';
import { ExpensesPanel } from '@/components/trip-detail/ExpensesPanel';
import { ExpenseModal } from '@/components/ExpenseModal';
import type { Expense } from '@/lib/expenses-api';
import { EDITORIAL_COLORS } from '@/lib/theme';

function Journal({ context }: { context: TripModuleContext }) {
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);
  const rates = context.data.rateSnapshot?.rates ?? {};
  return <View style={styles.wrap}>
    <View style={styles.intro}><Text style={styles.title}>旅費與分帳</Text><Text style={styles.hint}>{context.trip.title} · {context.data.expenses.length} 筆交易，含預算與旅伴結算</Text></View>
    <ExpensesPanel tripId={context.tripId} userId={context.data.userId} expenses={context.data.expenses} members={context.data.members} rates={rates} rateLabel="依匯率計算" themeMode="system" onEdit={(expense) => { setEditing(expense); setModal(true); }} onDelete={(expense) => context.data.removeExpense(expense.id)} onExpenseSettled={context.data.reload} onAdd={() => { setEditing(null); setModal(true); }} />
    <ExpenseModal visible={modal} tripId={context.tripId} expense={editing} members={context.data.members} userId={context.data.userId ?? ''} rateSnapshot={context.data.rateSnapshot} onLockRate={context.data.lockRate} onClose={() => setModal(false)} onSave={async (expense, splits) => { await context.data.saveExpenseRecord(expense, splits); setModal(false); }} />
  </View>;
}
export default function JournalScreen() { return <TripModuleLayout active="journal" title="旅行記帳" eyebrow="TRIP JOURNAL">{(context) => <Journal context={context} />}</TripModuleLayout>; }
const styles=StyleSheet.create({wrap:{gap:9},intro:{paddingHorizontal:2,paddingVertical:4},title:{fontSize:18,fontWeight:'900',color:EDITORIAL_COLORS.charcoal},hint:{marginTop:4,color:EDITORIAL_COLORS.taupe}});
