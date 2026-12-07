import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AppBottomNavigation } from '@/components/AppBottomNavigation';
import { PuppyMascot } from '@/components/PuppyMascot';
import { EDITORIAL_COLORS } from '@/lib/theme';
export default function MoreScreen(){
 const router=useRouter();
 const actions=[['\u500b\u4eba\u8cc7\u6599','\u7ba1\u7406\u5e33\u865f\u8207\u65c5\u884c\u504f\u597d'],['\u5171\u4eab\u65c5\u7a0b','\u9080\u8acb\u65c5\u4f34\u4e00\u8d77\u898f\u5283'],['\u96e2\u7dda\u540c\u6b65','\u6aa2\u8996\u7db2\u8def\u8207\u540c\u6b65\u72c0\u614b'],['\u8a2d\u5b9a','\u8a9e\u8a00\u3001\u4e3b\u984c\u8207\u901a\u77e5']];
 return <View style={styles.root}><View style={styles.content}><View style={styles.hero}><PuppyMascot puppy="journal-reading" size={65} accessibilityLabel="travel puppy"/><View><Text style={styles.eyebrow}>TRAVEL JOURNAL</Text><Text style={styles.title}>\u66f4\u591a\u529f\u80fd</Text><Text style={styles.copy}>\u628a\u65c5\u884c\u5de5\u5177\u6536\u5728\u4e00\u8655</Text></View></View>{actions.map(([title,copy],i)=><Pressable key={title} style={styles.item} onPress={()=>router.push('/')}><View style={styles.icon}><Text style={styles.iconText}>{['☺','↗','⟳','⚙'][i]}</Text></View><View style={styles.itemCopy}><Text style={styles.itemTitle}>{title}</Text><Text style={styles.copy}>{copy}</Text></View><Text style={styles.chevron}>›</Text></Pressable>)}</View><AppBottomNavigation active="more"/></View>;
}
const styles=StyleSheet.create({root:{flex:1,backgroundColor:EDITORIAL_COLORS.oat},content:{width:'100%',maxWidth:900,alignSelf:'center',padding:16,paddingBottom:120,gap:10},hero:{minHeight:105,flexDirection:'row',alignItems:'center',gap:10,padding:16,borderRadius:18,backgroundColor:EDITORIAL_COLORS.terracottaSoft},eyebrow:{fontSize:10,letterSpacing:1.4,color:EDITORIAL_COLORS.taupe,fontWeight:'800'},title:{fontSize:25,fontWeight:'900',color:EDITORIAL_COLORS.charcoal},copy:{fontSize:11,color:EDITORIAL_COLORS.taupe,marginTop:3},item:{minHeight:70,flexDirection:'row',alignItems:'center',gap:10,padding:12,borderRadius:14,backgroundColor:EDITORIAL_COLORS.paper},icon:{width:40,height:40,alignItems:'center',justifyContent:'center',borderRadius:12,backgroundColor:EDITORIAL_COLORS.sand},iconText:{fontSize:20,color:EDITORIAL_COLORS.charcoal},itemCopy:{flex:1},itemTitle:{fontSize:14,fontWeight:'800',color:EDITORIAL_COLORS.charcoal},chevron:{fontSize:22,color:EDITORIAL_COLORS.taupe}});

