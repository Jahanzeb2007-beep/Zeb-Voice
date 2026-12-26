import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { useVideoPlayer, VideoView } from 'expo-video';

const VIDEOS = { owner: require('./assets/entry/owner.mp4'), official: require('./assets/entry/official.mp4') };
export type Entry = keyof typeof VIDEOS;
export const entryFor = (rank?: string): Entry | null => (rank?.startsWith('owner') ? 'owner' : rank === 'official' ? 'official' : null);

// The full-screen entry video, with sound, over the whole room.
export function EntryVideo({ kind, done }: { kind: Entry; done: () => void }) {
  const player = useVideoPlayer(VIDEOS[kind], (p) => { p.volume = 1; p.audioMixingMode = 'mixWithOthers'; p.play(); });
  useEffect(() => {
    const end = player.addListener('playToEnd', done);
    const safety = setTimeout(done, 13000);
    return () => { end.remove(); clearTimeout(safety); };
  }, []);
  return (
    <View style={[StyleSheet.absoluteFill, { zIndex: 60, elevation: 60, backgroundColor: '#000' }]}>
      <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="cover" nativeControls={false} surfaceType="textureView" />
    </View>
  );
}
