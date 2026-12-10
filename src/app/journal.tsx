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
    <View style={styles.intro}><View style={styles.introCopy}><Text style={styles.eyebrow}>TRIP SPENDING</Text><Text style={styles.hint}>旅費和旅伴分帳，集中記在這裡。</Text></View><View style={styles.transactionCount}><Text style={styles.count}>{context.data.expenses.length}</Text><Text style={styles.countLabel}>筆交易</Text></View></View>
    <ExpensesPanel tripId={context.tripId} userId={context.data.userId} expenses={context.data.expenses} members={context.data.members} rates={rates} rateLabel="依匯率計算" themeMode="system" onEdit={(expense) => { setEditing(expense); setModal(true); }} onDelete={(expense) => context.data.removeExpense(expense.id)} onExpenseSettled={context.data.reload} onAdd={() => { setEditing(null); setModal(true); }} />
    <ExpenseModal visible={modal} tripId={context.tripId} expense={editing} members={context.data.members} userId={context.data.userId ?? ''} rateSnapshot={context.data.rateSnapshot} onLockRate={context.data.lockRate} onClose={() => setModal(false)} onSave={async (expense, splits) => { await context.data.saveExpenseRecord(expense, splits); setModal(false); }} />
  </View>;
}
export default function JournalScreen() { return <TripModuleLayout active="journal" title="旅行記帳" eyebrow="TRIP JOURNAL">{(context) => <Journal context={context} />}</TripModuleLayout>; }
const styles=StyleSheet.create({wrap:{gap:15},intro:{minHeight:82,flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:12,paddingHorizontal:18,paddingVertical:14,borderRadius:21,backgroundColor:EDITORIAL_COLORS.biscuit,borderWidth:1,borderColor:'#E8D9C8'},introCopy:{flex:1,minWidth:0,gap:5},eyebrow:{color:EDITORIAL_COLORS.terracotta,fontSize:9,letterSpacing:1.5,fontWeight:'900'},hint:{color:EDITORIAL_COLORS.charcoal,fontSize:13,lineHeight:19,fontWeight:'700'},transactionCount:{minWidth:58,alignItems:'center',justifyContent:'center',paddingHorizontal:10,paddingVertical:7,borderRadius:15,backgroundColor:EDITORIAL_COLORS.paper},count:{color:EDITORIAL_COLORS.terracotta,fontSize:17,fontWeight:'900'},countLabel:{color:EDITORIAL_COLORS.taupe,fontSize:9,fontWeight:'700'}});
