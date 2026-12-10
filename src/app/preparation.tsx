import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { TripModuleLayout, type TripModuleContext } from '@/components/TripModuleLayout';
import { PackingPanel } from '@/components/PackingPanel';
import { EDITORIAL_COLORS } from '@/lib/theme';
function Preparation({ context }: { context: TripModuleContext }) {
 return <View style={styles.wrap}><Text style={styles.copy}>依照目的地與出發日期，和旅伴一起確認每項準備。</Text>
 <PackingPanel tripId={context.tripId} userId={context.data.userId} members={context.data.members} destination={context.trip.destination} tripStartDate={context.trip.start_date} items={context.data.items} refreshToken={context.data.packingRevision} />
 </View>;
}
export default function PreparationScreen(){return <TripModuleLayout active="preparation" title="旅行準備" eyebrow="TRIP PREPARATION">{(context)=><Preparation context={context}/>}</TripModuleLayout>}
const styles=StyleSheet.create({wrap:{gap:12},copy:{fontSize:13,lineHeight:19,color:EDITORIAL_COLORS.taupe}});
