import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AppBottomNavigation } from '@/components/AppBottomNavigation';
import { PuppyMascot } from '@/components/PuppyMascot';
import { EDITORIAL_COLORS } from '@/lib/theme';
export default function MoreScreen(){
 const router=useRouter();
 const actions=[['個人資料','管理帳號與旅行偏好'],['共享旅程','邀請旅伴一起規劃'],['離線同步','檢視網路與同步狀態'],['設定','語言、主題與通知']];
 return <View style={styles.root}><View style={styles.content}><View style={styles.hero}><PuppyMascot puppy="journal-reading" size={65} accessibilityLabel="travel puppy"/><View><Text style={styles.eyebrow}>TRAVEL JOURNAL</Text><Text style={styles.title}>更多功能</Text><Text style={styles.copy}>把旅行工具收在一處</Text></View></View>{actions.map(([title,copy],i)=><Pressable key={title} style={styles.item} onPress={()=>router.push('/')}><View style={styles.icon}><Text style={styles.iconText}>{['☺','↗','⟳','⚙'][i]}</Text></View><View style={styles.itemCopy}><Text style={styles.itemTitle}>{title}</Text><Text style={styles.copy}>{copy}</Text></View><Text style={styles.chevron}>›</Text></Pressable>)}</View><AppBottomNavigation active="more"/></View>;
}
const styles=StyleSheet.create({root:{flex:1,backgroundColor:EDITORIAL_COLORS.oat},content:{width:'100%',maxWidth:900,alignSelf:'center',padding:16,paddingBottom:120,gap:10},hero:{minHeight:105,flexDirection:'row',alignItems:'center',gap:10,padding:16,borderRadius:18,backgroundColor:EDITORIAL_COLORS.terracottaSoft},eyebrow:{fontSize:10,letterSpacing:1.4,color:EDITORIAL_COLORS.taupe,fontWeight:'800'},title:{fontSize:25,fontWeight:'900',color:EDITORIAL_COLORS.charcoal},copy:{fontSize:11,color:EDITORIAL_COLORS.taupe,marginTop:3},item:{minHeight:70,flexDirection:'row',alignItems:'center',gap:10,padding:12,borderRadius:14,backgroundColor:EDITORIAL_COLORS.paper},icon:{width:40,height:40,alignItems:'center',justifyContent:'center',borderRadius:12,backgroundColor:EDITORIAL_COLORS.sand},iconText:{fontSize:20,color:EDITORIAL_COLORS.charcoal},itemCopy:{flex:1},itemTitle:{fontSize:14,fontWeight:'800',color:EDITORIAL_COLORS.charcoal},chevron:{fontSize:22,color:EDITORIAL_COLORS.taupe}});

