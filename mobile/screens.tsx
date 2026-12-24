import { Alert, Pressable, ScrollView, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { C } from './theme';

export const soon = () => Alert.alert('Coming soon', 'Ye feature next update mein aayega.');

function Tap({ children, style }: { children: React.ReactNode; style?: ViewStyle | ViewStyle[] }) {
  return <Pressable style={style} onPress={soon}>{children}</Pressable>;
}
const T = ({ c, z = 14, children }: { c?: string; z?: number; children: React.ReactNode }) =>
  <Text style={{ color: c || C.white, fontSize: z, fontWeight: z > 15 ? '700' : '400', textAlign: 'center' }}>{children}</Text>;

const list = (items: string[], icon: string, sub: string, action: string) => items.map((n) => (
  <Tap key={n} style={g.row}><T z={28}>{icon}</T><View style={g.grow}><T z={16}>{n}</T><T c={C.dim}>{sub}</T></View><View style={g.pill}><T>{action}</T></View></Tap>
));
const tiles = (items: string[], w: '48%' | '31%', shape: ViewStyle = {}) => (
  <View style={g.grid}>{items.map((i) => { const [icon, name] = i.split('|'); return (
    <Tap key={i} style={[g.tile, { width: w }, shape]}><T z={34}>{icon}</T><T>{name}</T></Tap>); })}</View>
);
const hero = (icon: string, title: string, sub: string, color = C.green) => (
  <View style={[g.hero, { backgroundColor: color }]}><T z={52}>{icon}</T><T z={20}>{title}</T><T>{sub}</T></View>
);
const chips = (items: string[]) => <View style={g.grid}>{items.map((c) => <Tap key={c} style={g.chip}><T c={C.gold}>{c}</T></Tap>)}</View>;
const stats = (items: string[]) => <View style={g.grid}>{items.map((n) => <Tap key={n} style={[g.tile, { width: '48%', borderLeftWidth: 4, borderColor: C.gold }]}><T z={26}>0</T><T c={C.dim}>{n}</T></Tap>)}</View>;

const PAGES: Record<string, () => React.ReactNode> = {
  Rank: () => <>{chips(['Daily', 'Weekly', 'Monthly'])}<View style={g.podium}>{[['🥈', 90], ['🥇', 130], ['🥉', 70]].map(([m, h]) => <Tap key={m} style={[g.step, { height: Number(h) }]}><T z={32}>{m}</T><T c={C.dim}>Empty</T></Tap>)}</View>{list(['Position 4', 'Position 5', 'Position 6'], '👤', '0 points', 'View')}</>,
  CP: () => <>{hero('💞', 'CP ranking', 'Top couples yahan nazar aayenge', '#7a1f45')}{list(['Couple 1', 'Couple 2', 'Couple 3'], '👩‍❤️‍👨', '0 love points', 'View')}</>,
  Family: () => <>{hero('🛡️', 'Your family', 'Abhi kisi family mein nahi')}{chips(['Create family', 'Join family'])}{list(['Shaheen', 'Markhor', 'Chand Tara'], '🏰', 'Sample family · 0 members', 'Join')}</>,
  Store: () => <>{chips(['Frames', 'Entrance', 'Bubbles', 'Themes'])}{tiles(['🖼️|Gold frame', '🌙|Crescent frame', '🚗|Car entry', '🦅|Shaheen entry', '💬|Green bubble', '🎆|Eid theme'], '48%', { paddingVertical: 28 })}</>,
  Backpack: () => <>{chips(['Gifts', 'Frames', 'Entries'])}{tiles(['➕|Empty', '➕|Empty', '➕|Empty', '➕|Empty', '➕|Empty', '➕|Empty', '➕|Empty', '➕|Empty', '➕|Empty'], '31%', { borderStyle: 'dashed', borderWidth: 1, borderColor: C.dim })}</>,
  Level: () => <>{hero('🚀', 'Level 1', '0 / 100 XP')}<View style={g.track}><View style={g.fill} /></View>{list(['Level 5', 'Level 10', 'Level 20'], '🔒', 'Naya badge unlock hoga', 'Locked')}</>,
  'Medal Wall': () => <>{hero('🎖️', '0 medals', 'Apne medals yahan sajayein', '#6b4e0f')}{tiles(['🏅|Speaker', '🎁|Gifter', '⭐|Star', '👑|King', '🔥|Active', '🤝|Friend'], '31%', { borderRadius: 60, aspectRatio: 1 })}</>,
  Reward: () => <>{hero('🎁', 'Daily check-in', 'Har din naya inaam')}{tiles(['🪙|Day 1', '🪙|Day 2', '🪙|Day 3', '💎|Day 4', '🪙|Day 5', '🪙|Day 6'], '31%')}{list(['Join a room', 'Speak 10 minutes'], '✅', 'Task', 'Go')}</>,
  Couple: () => <><View style={g.podium}><Tap style={g.avatar}><T z={40}>👤</T></Tap><T z={36}>❤️</T><Tap style={g.avatar}><T z={40}>➕</T></Tap></View>{hero('💍', 'No partner yet', 'Invite karke CP banayein', '#7a1f45')}{chips(['Send request', 'Rings'])}</>,
  Settings: () => <>{['Account', 'Privacy', 'Notifications', 'Language', 'Blocked users', 'Help', 'About'].map((n) => <Tap key={n} style={g.setting}><T z={16}>{n}</T><T c={C.gold}>›</T></Tap>)}</>,
  Invite: () => <>{hero('💌', 'Invite friends', 'Apna code share karein')}<Tap style={g.code}><T c={C.gold} z={30}>ZEB - - - -</T></Tap>{chips(['Copy code', 'WhatsApp', 'Share'])}</>,
  'Live data': () => <>{chips(['Today', '7 days', '30 days'])}{stats(['Live minutes', 'Gifts received', 'New followers', 'Room visitors'])}</>,
  'Data Center': () => <><View style={g.chart}>{[20, 45, 30, 70, 50, 90, 60].map((h, i) => <View key={i} style={[g.column, { height: h }]} />)}</View><T c={C.dim}>Sample chart</T>{list(['Earnings report', 'Audience report', 'Room report'], '📊', 'No data yet', 'Open')}</>,
  Games: () => <>{hero('🎲', 'Game zone', 'Dosto ke saath khelein')}{tiles(['🎲|Ludo', '🃏|Cards', '🎯|Carrom', '🏏|Cricket', '♟️|Chess', '🎡|Lucky wheel'], '48%', { paddingVertical: 34, borderRadius: 24 })}</>,
  Explore: () => <>{chips(['Nearby', 'New', 'Music', 'Shayari', 'Cricket'])}{list(['Mehfil', 'Cricket Adda', 'Sur Sangeet', 'Gup Shup'], '🧭', 'Sample topic', 'Explore')}</>,
  Message: () => <>{list(['System', 'Family chat', 'Friend requests', 'Gift notices'], '💬', 'No new messages', 'Open')}</>,
  Search: () => <><Tap style={g.code}><T c={C.dim}>🔍 Name ya ID likhein</T></Tap>{chips(['Users', 'Rooms', 'Families'])}</>,
  Coins: () => <>{hero('🪙', '0 coins', 'Wallet', '#6b4e0f')}{tiles(['🪙|100', '🪙|500', '💰|1,000', '💰|5,000'], '48%')}</>,
  'VIP/SVIP': () => <>{hero('👑', 'VIP membership', 'Khaas faide', '#6b4e0f')}{chips(['VIP', 'SVIP'])}{list(['Gold name', 'Special entry', 'Profile frame'], '✨', 'VIP benefit', 'Get')}</>,
  Following: () => <>{hero('🤍', 'Following', 'Jin ko follow karenge, un ke rooms yahan')}</>,
  Events: () => <>{list(['Eid Mela', '14 August Jashan', 'PSL Night'], '📅', 'Sample event', 'Details')}</>,
};

export function Page({ name }: { name: string }) {
  return <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 20 }}>{PAGES[name]?.()}</ScrollView>;
}

const g = StyleSheet.create({
  grow: { flex: 1, alignItems: 'flex-start' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.card, borderRadius: 16, padding: 12, marginTop: 8 },
  pill: { backgroundColor: C.green, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 6 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10, marginTop: 10 },
  tile: { backgroundColor: C.card, borderRadius: 14, padding: 14, alignItems: 'center', justifyContent: 'center' },
  hero: { borderRadius: 22, padding: 20, marginTop: 8, borderBottomWidth: 4, borderColor: C.gold },
  chip: { borderWidth: 1, borderColor: C.gold, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 8 },
  podium: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 10, marginVertical: 14 },
  step: { width: '30%', backgroundColor: C.card, borderTopWidth: 4, borderColor: C.gold, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  track: { height: 12, borderRadius: 6, backgroundColor: C.card, marginVertical: 12, overflow: 'hidden' },
  fill: { width: '4%', height: 12, backgroundColor: C.gold },
  avatar: { width: 96, height: 96, borderRadius: 48, borderWidth: 3, borderColor: C.gold, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' },
  setting: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 16, borderBottomWidth: 1, borderColor: C.card },
  code: { borderWidth: 1, borderStyle: 'dashed', borderColor: C.gold, borderRadius: 16, padding: 18, marginTop: 12 },
  chart: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-around', height: 120, backgroundColor: C.card, borderRadius: 16, padding: 12, marginVertical: 8 },
  column: { width: 22, backgroundColor: C.gold, borderRadius: 6 },
});
