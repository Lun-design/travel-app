import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { TripModuleLayout, type TripModuleContext } from '@/components/TripModuleLayout';
import { PackingPanel } from '@/components/PackingPanel';
import { PuppyMascot } from '@/components/PuppyMascot';
import { EDITORIAL_COLORS, type ThemeMode } from '@/lib/theme';
import { loadThemeMode } from '@/lib/theme-preference';
function Preparation({ context }: { context: TripModuleContext }) {
 const [themeMode, setThemeMode] = useState<ThemeMode>('light');
 useEffect(() => {
  let active = true;
  void loadThemeMode().then((mode) => { if (active) setThemeMode(mode); });
  return () => { active = false; };
 }, []);
 return <View style={styles.wrap}><View style={styles.intro}><View style={styles.introCopy}><Text style={styles.eyebrow}>PACK WITH YOUR PUP</Text><Text style={styles.introTitle}>出發前，一起確認</Text><Text style={styles.copy}>依照目的地與出發日期，和旅伴確認行李與待辦事項。</Text></View><View style={styles.puppy}><PuppyMascot puppy="journal-reading" size={72} accessibilityLabel="小狗陪你整理行李" /></View></View>
 <PackingPanel themeMode={themeMode} tripId={context.tripId} userId={context.data.userId} members={context.data.members} destination={context.trip.destination} tripStartDate={context.trip.start_date} items={context.data.items} refreshToken={context.data.packingRevision} />
 </View>;
}
export default function PreparationScreen(){return <TripModuleLayout active="preparation" title="旅行準備" eyebrow="TRIP PREPARATION">{(context)=><Preparation context={context}/>}</TripModuleLayout>}
const styles=StyleSheet.create({wrap:{gap:16},intro:{minHeight:112,flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:10,padding:18,borderRadius:22,backgroundColor:EDITORIAL_COLORS.sage,borderWidth:1,borderColor:'#D0DCCB'},introCopy:{flex:1,minWidth:0,gap:4},eyebrow:{fontSize:9,letterSpacing:1.5,fontWeight:'900',color:'#5F7259'},introTitle:{fontSize:18,fontWeight:'900',color:EDITORIAL_COLORS.charcoal},copy:{fontSize:12,lineHeight:18,color:EDITORIAL_COLORS.taupe},puppy:{width:76,height:76,alignItems:'center',justifyContent:'center',borderRadius:24,backgroundColor:'rgba(255,254,252,0.72)'}});
