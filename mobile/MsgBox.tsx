import { useEffect, useRef, useState } from 'react';
import { Keyboard, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

/** The writing bar that sits on top of the keyboard. */
export function MsgBox({ text, setText, send, close }: { text: string; setText: (v: string) => void; send: () => void; close: () => void }) {
  const root = useRef<React.ComponentRef<typeof View>>(null);
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);
  const [lift, setLift] = useState(0);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', (e) => root.current?.measureInWindow((_x, y, _w, h) => setLift(Math.max(0, y + h - e.endCoordinates.screenY))));
    const hide = Keyboard.addListener('keyboardDidHide', () => setLift(0));
    return () => { show.remove(); hide.remove(); };
  }, []);
  return (
    <Modal transparent statusBarTranslucent navigationBarTranslucent animationType="fade" onRequestClose={close} onShow={() => { setTimeout(() => input.current?.focus(), 100); }}>
      <View ref={root} collapsable={false} style={{ flex: 1, justifyContent: 'flex-end', paddingBottom: lift }}>
        <Pressable style={{ flex: 1 }} onPress={close} />
        <View style={s.bar}>
          <TextInput ref={input} style={s.input} value={text} onChangeText={setText} placeholder="Say something" placeholderTextColor="#888" multiline maxLength={300} />
          <Pressable style={[s.send, !text.trim() && { opacity: 0.4 }]} onPress={send}><Text style={s.arrow}>➤</Text></Pressable>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, padding: 8, backgroundColor: '#fff' },
  input: { flex: 1, maxHeight: 100, backgroundColor: '#f1f1f4', borderRadius: 22, paddingHorizontal: 16, paddingVertical: 10, color: '#111' },
  send: { width: 46, height: 46, borderRadius: 23, backgroundColor: '#1fb567', alignItems: 'center', justifyContent: 'center' },
  arrow: { color: '#fff', fontSize: 20 },
});
