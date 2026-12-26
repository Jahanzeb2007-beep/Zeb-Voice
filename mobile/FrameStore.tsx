import { Ruby } from './Ruby';
import { useEffect, useState } from 'react';
import { Alert, FlatList, Image, ImageSourcePropType, StyleSheet, Text, View } from 'react-native';
import { Pressable } from './Motion';
import { Image as Animated } from 'expo-image';
import { FRAMES, FrameItem, LIFE_PRICE, MONTH_PRICE } from './frames';
import { C } from './theme';
import { Glow, play, Sparks } from './FrameFx';

export type Worn = Record<string, string>;
type Store = { coins: number; owned: Record<string, number>; worn: string };

const COLORS: Record<string, string> = {
  vip1: '#4fc3f7', vip2: '#4fc3f7', vip3: '#4fc3f7', vip4: '#4fc3f7', vip5: '#4fc3f7', vip6: '#4fc3f7', vip7: '#ffd23f', host: '#5ff0d0', agency: '#c07bff', bdadmin: '#59b8ff', manager: '#3dffa0', cs: '#ff4d6d', coinseller: '#ffb300', official: '#ffe27a',
  malaysia: '#ffd23f', indonesia1: '#ff5252', indonesia2: '#ff7043', indonesia3: '#ffca28', turkey: '#ff3b3b', uk: '#5c8dff', usa: '#4fc3f7', china: '#ffb300',
  saudi: '#4dff88', bhutan: '#ff9800', nepal: '#ff4d6d', india: '#ff9933', pakistan: '#3dffa0', svip1: '#7c8bff', svip2: '#d46bff', svip3: '#b388ff',
};

/** A DP with its animated frame. The photo is drawn ON TOP, inside the ring, so art never covers the face. */
export function Avatar({ source, size, frame }: { source: ImageSourcePropType; size: number; frame?: string }) {
  const item = FRAMES.find((f) => f.id === frame);
  if (item && size < 90) size = Math.round(size * 1.3); // worn frames show bigger, so the animation is clear
  const box = item ? size / (item.hole * 2) : size;
  const left = item ? box * item.cx - size / 2 : 0;
  const top = item ? box * item.cy - size / 2 : 0;
  const color = (item && COLORS[item.id]) || C.gold;
  return (
    <View style={{ width: box, height: box }}>
      {item && <Glow box={box} color={color} />}
      {item && <Animated source={item.image} style={StyleSheet.absoluteFill} contentFit="contain" />}
      {item && <Sparks box={box} cx={box * item.cx} cy={box * item.cy} radius={size / 2} color={color} />}
      <Image source={source} style={{ position: 'absolute', left: left - (item ? size * 0.07 : 0), top: top - (item ? size * 0.07 : 0), width: size * (item ? 1.14 : 1), height: size * (item ? 1.14 : 1), borderRadius: size, backgroundColor: C.card }} />
    </View>
  );
}

export function FrameStore({ mine, photo, request }: { mine: boolean; photo: ImageSourcePropType; request: (path: string, method?: string, body?: object) => Promise<any> }) {
  const [store, setStore] = useState<Store>({ coins: 0, owned: {}, worn: '' });
  const [pick, setPick] = useState<FrameItem>();
  const [plan, setPlan] = useState('7');
  const [busy, setBusy] = useState(false);
  const [sound, setSound] = useState(true);
  const beep = (name: Parameters<typeof play>[0]) => sound && play(name);
  const run = (path: string, body?: object) => {
    setBusy(true);
    request(path, body ? 'POST' : 'GET', body).then((r) => { setStore(r); if (body) beep('success'); }).catch((e) => Alert.alert('Problem', e.message)).finally(() => setBusy(false));
  };
  useEffect(() => run('/api/store'), []);

  const list = mine ? FRAMES.filter((f) => f.id in store.owned) : FRAMES;
  const shown = pick || list.find((f) => f.id === store.worn) || list[0];
  const owned = !!shown && shown.id in store.owned;
  const locked = (f: FrameItem) => Alert.alert(f.name, `${f.lock || `Reach SVIP ${f.svip}`}. The frame then appears in your Backpack, where you can tap Use.`);
  const price = plan === '7' ? shown?.week : plan === '30' ? MONTH_PRICE : LIFE_PRICE;
  const until = shown ? store.owned[shown.id] : 0;

  return (
    <View style={{ flex: 1 }}>
      <Text style={s.gold}><Ruby /> {store.coins.toLocaleString()} Ruby</Text>
      <Pressable style={s.mute} onPress={() => setSound(!sound)}><Text style={s.text}>{sound ? '🔊' : '🔇'}</Text></Pressable>
      <View style={s.center}>{shown && <Avatar source={photo} size={96} frame={shown.id} />}</View>
      <FlatList
        data={list} numColumns={3} keyExtractor={(f) => f.id} extraData={[store, shown]}
        ListEmptyComponent={<Text style={s.text}>No frames yet.</Text>}
        renderItem={({ item }) => (
          <Pressable style={[s.tile, shown?.id === item.id && s.chosen]} onPress={() => { setPick(item); const shut = !!(item.svip || item.lock) && !(item.id in store.owned); beep(shut ? 'locked' : 'select'); if (shut) locked(item); }}>
            <Animated source={item.image} style={s.art} autoplay={shown?.id === item.id} />
            <Text style={s.text}>{item.name}</Text>
            <Text style={s.gold}>{item.id === store.worn ? '✓ In use' : item.id in store.owned ? 'Owned' : item.svip ? `🔒 SVIP ${item.svip} only` : item.lock ? '🔒 Info' : <><Ruby /> {item.week!.toLocaleString()}</>}</Text>
          </Pressable>
        )}
      />
      {shown && (
        <View>
          {owned && <Text style={s.text}>{until ? `${Math.ceil((until - Date.now()) / 86400000)} days left` : 'Lifetime'}</Text>}
          {!!shown.week && until !== 0 && (
            <View style={s.row}>
              {[['7', `7 days\n${shown.week.toLocaleString()}`], ['30', `1 month\n${MONTH_PRICE.toLocaleString()}`], ['life', `Lifetime\n${LIFE_PRICE.toLocaleString()}`]].map(([id, label]) => (
                <Pressable key={id} style={[s.plan, plan === id && s.chosen]} onPress={() => setPlan(id)}><Text style={s.text}>{label}</Text></Pressable>
              ))}
            </View>
          )}
          <View style={s.row}>
            {owned && <Pressable disabled={busy} style={s.button} onPress={() => run('/api/store/use', { id: store.worn === shown.id ? '' : shown.id })}><Text style={s.text}>{store.worn === shown.id ? 'Utaarein' : 'Use'}</Text></Pressable>}
            {!!shown.week && until !== 0 && <Pressable disabled={busy} style={s.button} onPress={() => run('/api/store/buy', { id: shown.id, plan })}><Text style={s.text}>Buy <Ruby /> {price?.toLocaleString()}</Text></Pressable>}
            {!!(shown.svip || shown.lock) && !owned && <Pressable style={s.button} onPress={() => locked(shown)}><Text style={s.text}>🔒 How to get it?</Text></Pressable>}
          </View>
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  text: { color: '#fff', textAlign: 'center' }, gold: { color: C.gold, textAlign: 'center', fontWeight: '700' },
  center: { alignItems: 'center' },
  mute: { position: 'absolute', right: 4, top: -6, padding: 8, zIndex: 2 },
  tile: { width: '31.8%', margin: '0.75%', padding: 4, borderRadius: 14, borderWidth: 2, borderColor: 'transparent', backgroundColor: C.card },
  art: { width: '100%', aspectRatio: 1 },
  chosen: { borderColor: C.gold },
  row: { flexDirection: 'row', gap: 6, marginVertical: 4 },
  plan: { flex: 1, borderWidth: 2, borderColor: C.card, borderRadius: 12, padding: 6 },
  button: { flex: 1, backgroundColor: '#b3246b', borderRadius: 22, padding: 12 },
});
