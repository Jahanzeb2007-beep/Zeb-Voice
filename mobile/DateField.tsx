import { useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const box = { backgroundColor: '#32204f', borderRadius: 14, padding: 10, borderBottomWidth: 4, borderColor: '#160a2a', elevation: 6 };
const white = { color: '#fff', fontWeight: '800' as const, textAlign: 'center' as const };
const pad = (n: number) => String(n).padStart(2, '0');

// A calendar for the date of birth. Gives YYYY-MM-DD.
export function DateField({ value, onPick }: { value?: string; onPick: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  const [year, setYear] = useState(Number(value?.slice(0, 4)) || 2000);
  const [month, setMonth] = useState(value ? Number(value.slice(5, 7)) - 1 : 0);
  const move = (m: number) => { const d = new Date(year, month + m, 1); if (d <= new Date() && d.getFullYear() >= 1930) { setYear(d.getFullYear()); setMonth(d.getMonth()); } };
  const first = new Date(year, month, 1).getDay();
  const days = new Date(year, month + 1, 0).getDate();
  return (
    <>
      <Pressable style={[box, { marginVertical: 4 }]} onPress={() => setOpen(true)}><Text style={white}>📅 {value || 'Date of birth'}</Text></Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <View style={{ flex: 1, justifyContent: 'center', padding: 16, backgroundColor: 'rgba(0,0,0,0.7)' }}>
          <View style={{ backgroundColor: '#1d1033', borderRadius: 24, padding: 12, gap: 8, borderWidth: 1, borderColor: '#ffd36b', borderBottomWidth: 6 }}>
            {([['Year', 12, String(year)], ['Month', 1, MONTHS[month]]] as const).map(([key, step, label]) => (
              <View key={key} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Pressable style={box} onPress={() => move(-step)}><Text style={white}>◀</Text></Pressable>
                <Text style={[white, { flex: 1, fontSize: 18 }]}>{label}</Text>
                <Pressable style={box} onPress={() => move(step)}><Text style={white}>▶</Text></Pressable>
              </View>
            ))}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
              {Array.from({ length: first + days }, (_, i) => {
                const day = i - first + 1;
                const date = `${year}-${pad(month + 1)}-${pad(day)}`;
                return (
                  <Pressable key={i} disabled={day < 1 || new Date(year, month, day) > new Date()} onPress={() => { onPick(date); setOpen(false); }} style={{ width: '14.28%', paddingVertical: 10, borderRadius: 12, backgroundColor: value === date ? '#b3246b' : 'transparent' }}>
                    <Text style={white}>{day > 0 ? day : ''}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}
