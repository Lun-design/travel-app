import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { TripModuleLayout, type TripModuleContext } from '@/components/TripModuleLayout';
import { PackingPanel } from '@/components/PackingPanel';
import { EDITORIAL_COLORS } from '@/lib/theme';
function Preparation({ context }: { context: TripModuleContext }) {
 return <View style={styles.wrap}><View style={styles.tip}><Text style={styles.title}>行李與待辦</Text><Text style={styles.copy}>{context.trip.title} · 和旅伴一起確認出發前準備</Text></View>
 <PackingPanel tripId={context.tripId} userId={context.data.userId} members={context.data.members} destination={context.trip.destination} tripStartDate={context.trip.start_date} items={context.data.items} refreshToken={context.data.packingRevision} />
 </View>;
}
export default function PreparationScreen(){return <TripModuleLayout active="preparation" title="旅行準備" eyebrow="TRIP PREPARATION">{(context)=><Preparation context={context}/>}</TripModuleLayout>}
const styles=StyleSheet.create({wrap:{gap:8},tip:{paddingHorizontal:2,paddingVertical:4},title:{fontSize:18,fontWeight:'900',color:EDITORIAL_COLORS.charcoal},copy:{marginTop:3,fontSize:11,color:EDITORIAL_COLORS.taupe}});
