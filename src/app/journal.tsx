import React, { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { TripModuleLayout, type TripModuleContext } from '@/components/TripModuleLayout';
import { ExpensesPanel } from '@/components/trip-detail/ExpensesPanel';
import { ExpenseModal } from '@/components/ExpenseModal';
import type { Expense } from '@/lib/expenses-api';
import { EDITORIAL_COLORS } from '@/lib/theme';

function Journal({ context }: { context: TripModuleContext }) {
  const [tab, setTab] = useState<'entry' | 'details' | 'accounts' | 'calendar'>('entry');
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);
  const tabs = [['entry','\u8a18\u5e33'],['details','\u660e\u7d30'],['accounts','\u5e33\u6236'],['calendar','\u884c\u4e8b\u66c6']] as const;
  const expenses = context.data.expenses;
  const rates = context.data.rateSnapshot?.rates ?? {};
  return <View style={styles.wrap}>
    <View style={styles.tabs}>{tabs.map(([key,label]) => <Pressable key={key} onPress={() => setTab(key)} style={[styles.tab, tab===key && styles.active]}><Text style={styles.tabText}>{label}</Text></Pressable>)}</View>
    {tab==='entry' ? <View style={styles.card}><Text style={styles.title}>\u5feb\u901f\u8a18\u5e33</Text><Text style={styles.hint}>{context.trip.title} \u00b7 {expenses.length} \u7b46\u4ea4\u6613</Text><Pressable style={styles.primary} onPress={() => { setEditing(null); setModal(true); }}><Text style={styles.primaryText}>+ \u65b0\u589e\u652f\u51fa</Text></Pressable></View> : null}
    <ExpensesPanel tripId={context.tripId} userId={context.data.userId} expenses={expenses} members={context.data.members} rates={rates} rateLabel="\u4f9d\u532f\u7387\u8a08\u7b97" themeMode="system" onEdit={(expense) => { setEditing(expense); setModal(true); }} onDelete={(expense) => context.data.removeExpense(expense.id)} onExpenseSettled={context.data.reload} onAdd={() => { setEditing(null); setModal(true); }} />
    <ExpenseModal visible={modal} tripId={context.tripId} expense={editing} members={context.data.members} userId={context.data.userId ?? ''} rateSnapshot={context.data.rateSnapshot} onLockRate={context.data.lockRate} onClose={() => setModal(false)} onSave={async (expense, splits) => { await context.data.saveExpenseRecord(expense, splits); setModal(false); }} />
  </View>;
}
export default function JournalScreen() { return <TripModuleLayout active="journal" title="\u65c5\u884c\u8a18\u5e33" eyebrow="TRIP JOURNAL">{(context) => <Journal context={context} />}</TripModuleLayout>; }
const styles=StyleSheet.create({wrap:{gap:9},tabs:{flexDirection:'row',gap:5},tab:{flex:1,alignItems:'center',justifyContent:'center',minHeight:42,borderRadius:11,backgroundColor:EDITORIAL_COLORS.sand},active:{backgroundColor:EDITORIAL_COLORS.terracotta},tabText:{color:EDITORIAL_COLORS.charcoal,fontWeight:'700',fontSize:11},card:{padding:15,borderRadius:15,backgroundColor:EDITORIAL_COLORS.terracottaSoft},title:{fontSize:18,fontWeight:'900',color:EDITORIAL_COLORS.charcoal},hint:{marginTop:4,color:EDITORIAL_COLORS.taupe},primary:{alignSelf:'flex-start',marginTop:12,paddingHorizontal:15,minHeight:40,justifyContent:'center',borderRadius:10,backgroundColor:EDITORIAL_COLORS.terracotta},primaryText:{color:EDITORIAL_COLORS.paper,fontWeight:'800'}});
