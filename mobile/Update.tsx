import { useEffect, useRef, useState } from 'react';
import { Alert, Animated, AppState, Pressable, Text } from 'react-native';
import * as Updates from 'expo-updates';
import { BUILD } from './build';
import { read, save } from './cache';

// Downloads a new version silently. It applies at once outside a room; inside a room the user chooses.
export function useAutoUpdate(inRoom: boolean) {
  const [ready, setReady] = useState(false);
  const busy = useRef(false);
  const check = async () => {
    if (__DEV__ || !Updates.isEnabled) return false;
    if (busy.current) return ready;
    busy.current = true;
    try {
      if (!(await Updates.checkForUpdateAsync()).isAvailable) return ready;
      const got = await Updates.fetchUpdateAsync();
      // An update that was already applied once but did not start is never reloaded again (no restart loop).
      const id = (got.manifest as { id?: string } | undefined)?.id || '';
      if (!got.isNew || (id && read('tried', '') === id)) return ready;
      save('tried', id);
      setReady(true);
      return true;
    } finally { busy.current = false; }
  };
  const apply = () => { Updates.reloadAsync().catch((e) => Alert.alert('Problem', e.message)); };
  useEffect(() => {
    const run = () => { check().catch(() => {}); };
    run();
    const timer = setInterval(run, 15000);
    const h = AppState.addEventListener('change', (s) => { if (s === 'active') run(); });
    return () => { clearInterval(timer); h.remove(); };
  }, []);
  useEffect(() => { if (ready && !inRoom) apply(); }, [ready, inRoom]);
  return { ready, check, apply };
}

export function UpdatePill({ update }: { update: ReturnType<typeof useAutoUpdate> }) {
  const [label, setLabel] = useState('');
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const a = Animated.loop(Animated.sequence([1, 0].map((toValue) => Animated.timing(t, { toValue, duration: 900, useNativeDriver: true }))));
    a.start();
    return () => a.stop();
  }, []);
  const press = async () => {
    setLabel('Checking…');
    try {
      if (await update.check()) update.apply();
      else Alert.alert('Zeb Voice', 'This is the latest version ✅');
    } catch { Alert.alert('Zeb Voice', 'Could not check for an update. Try again.'); }
    setLabel('');
  };
  return (
    <Animated.View style={{ alignSelf: 'center', transform: [{ scale: t.interpolate({ inputRange: [0, 1], outputRange: [1, 1.08] }) }] }}>
      <Pressable onPress={press} style={{ paddingHorizontal: 16, paddingVertical: 10, borderRadius: 22, backgroundColor: '#1f9d6b', borderBottomWidth: 4, borderColor: '#0c5c3d', elevation: 10 }}>
        <Text style={{ color: '#fff', fontWeight: '900' }}>{label || `🚀 Version 1.0.${BUILD}`}</Text>
      </Pressable>
    </Animated.View>
  );
}
