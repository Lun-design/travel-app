import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { TripModuleLayout, type TripModuleContext } from '@/components/TripModuleLayout';
import { PackingPanel } from '@/components/PackingPanel';
import { EDITORIAL_COLORS } from '@/lib/theme';
function Preparation({ context }: { context: TripModuleContext }) {
 const [tab,setTab]=useState<'tasks'|'luggage'|'lists'>('luggage');
 const tabs=[['tasks','\u5f85\u8fa6'],['luggage','\u884c\u674e'],['lists','\u5e38\u7528\u6e05\u55ae']] as const;
 return <View style={styles.wrap}><View style={styles.tabs}>{tabs.map(([key,label])=><Pressable key={key} onPress={()=>setTab(key)} style={[styles.tab,tab===key&&styles.active]}><Text style={[styles.tabText,tab===key&&styles.activeText]}>{label}</Text></Pressable>)}</View>
 <View style={styles.tip}><Text style={styles.title}>{tab==='tasks'?'\u65c5\u884c\u5f85\u8fa6':tab==='lists'?'\u5e38\u7528\u6e05\u55ae':'\u884c\u674e\u6e05\u55ae'}</Text><Text style={styles.copy}>{context.trip.title} \u00b7 \u6253\u5305\u9032\u5ea6\u8207\u65c5\u884c\u63d0\u9192</Text></View>
 <PackingPanel tripId={context.tripId} userId={context.data.userId} members={context.data.members} destination={context.trip.destination} tripStartDate={context.trip.start_date} items={context.data.items} refreshToken={context.data.packingRevision} />
 </View>;
}
export default function PreparationScreen(){return <TripModuleLayout active="preparation" title="\u65c5\u884c\u6e96\u5099" eyebrow="TRIP PREPARATION">{(context)=><Preparation context={context}/>}</TripModuleLayout>}
const styles=StyleSheet.create({wrap:{gap:10},tabs:{flexDirection:'row',gap:6},tab:{flex:1,minHeight:46,alignItems:'center',justifyContent:'center',paddingHorizontal:3,borderRadius:12,backgroundColor:EDITORIAL_COLORS.sand},active:{backgroundColor:EDITORIAL_COLORS.terracotta},tabText:{fontSize:11,fontWeight:'700',color:EDITORIAL_COLORS.charcoal},activeText:{color:EDITORIAL_COLORS.paper},tip:{padding:13,borderRadius:13,backgroundColor:EDITORIAL_COLORS.terracottaSoft},title:{fontSize:16,fontWeight:'800',color:EDITORIAL_COLORS.charcoal},copy:{marginTop:3,fontSize:11,color:EDITORIAL_COLORS.taupe}});
