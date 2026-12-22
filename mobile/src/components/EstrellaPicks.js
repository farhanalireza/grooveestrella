import React, { useState } from 'react';
import { View, Text, TextInput, Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useTheme } from '../context/ThemeContext';
import { FONTS } from '../constants/theme';

const scenes = [
  { name: 'Focus', cues: /^(?:focus|study|studying|work|working|coding|desk|read|reading)$/, note: 'A steady pulse with room for thought.', title: 'Awake', artist: 'Tycho' },
  { name: 'Slow dance', cues: /^(?:date|dance|love|romantic|slow)$/, note: 'Start with a little soul.', title: 'By Your Side', artist: 'Sade' },
  { name: 'Lift me up', cues: /^(?:happy|joy|sunny|smile|lift)$/, note: 'Sunshine in the rhythm section.', title: 'Lovely Day', artist: 'Bill Withers' },
  { name: 'After dark', cues: /^(?:sad|night|midnight|quiet|sleep|blue|relax|chill)$/, note: 'Just a close voice and a quiet guitar.', title: 'Pink Moon', artist: 'Nick Drake' },
  { name: 'Energy', cues: /^(?:gym|running|run|energy|workout|party|energetic)$/, note: 'Bring the bass in early.', title: 'Genesis', artist: 'Justice' },
];

function matchScene(input) {
  const words = input.toLowerCase().match(/[a-z]+/g) || [];
  let best = null;
  let score = 0;
  for (const scene of scenes) {
    const hits = words.filter(word => scene.cues.test(word)).length;
    if (hits > score) {
      score = hits;
      best = scene;
    }
  }
  return best;
}

export default function EstrellaPicks({ onSearch }) {
  const { colors } = useTheme();
  const [selected, setSelected] = useState(scenes[0]);
  const [prompt, setPrompt] = useState('');
  function suggest() {
    if (prompt.trim()) setSelected(matchScene(prompt));
  }
  return (
    <View style={styles.section}>
      <View style={styles.row}>
        <View style={styles.wave}>
          {[6, 14, 9, 24, 16, 8, 13, 5].map((height, i) => (
            <View key={i} style={{ height, backgroundColor: colors.accent, width: 3, borderRadius: 3 }} />
          ))}
        </View>
        <Text style={[styles.heading, { color: colors.text }]}>Estrella’s picks</Text>
      </View>
      <View style={[styles.prompt, { backgroundColor: colors.surface }]}>
        <TextInput style={{ fontFamily: FONTS.body, flex: 1, fontSize: 16, color: colors.text }}
          placeholder="What’s the mood?" placeholderTextColor={colors.textSecondary}
          value={prompt} onChangeText={setPrompt} onSubmitEditing={suggest} returnKeyType="send" />
        <Pressable accessibilityRole="button" accessibilityLabel="Suggest a song" onPress={suggest}
          style={{ padding: 12 }} disabled={!prompt.trim()}>
          <Ionicons name="arrow-up-circle" size={26} color={colors.accent} />
        </Pressable>
      </View>
      <View style={styles.row}>
        {scenes.map(scene => (
          <Pressable key={scene.name} onPress={() => { setPrompt(''); setSelected(scene); }} accessibilityRole="button"
            accessibilityState={{ selected: selected === scene }}
            style={[styles.chip, { backgroundColor: selected === scene ? colors.accent : colors.surface }]}>
            <Text style={{ fontFamily: FONTS.bodySemiBold, fontWeight: '600', color: selected === scene ? colors.bg : colors.text }}>{scene.name}</Text>
          </Pressable>
        ))}
      </View>
      {selected ? <Animated.View key={selected.title} entering={FadeInDown.duration(220)}>
        <Text style={[styles.note, { color: colors.textSecondary }]}>{selected.note}</Text>
        <Pressable accessibilityRole="button" onPress={() => onSearch(selected.title + ' ' + selected.artist)}
          style={({ pressed }) => [styles.row, { opacity: pressed ? 0.6 : 1, paddingVertical: 10 }]}>
          <Text style={[styles.track, { color: colors.accent }]}>{selected.title} · {selected.artist}</Text>
          <Ionicons name="arrow-forward" size={18} color={colors.accent} />
        </Pressable>
      </Animated.View> : (
        <Text style={[styles.note, { color: colors.textSecondary }]}>I need one more clue. Try “quiet night” or pick a mood above.</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  prompt: { flexDirection: 'row', alignItems: 'center', paddingLeft: 16, borderRadius: 32 },
  section: { width: '100%', maxWidth: 520, marginVertical: 24, gap: 14 },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  wave: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  heading: { fontFamily: FONTS.display, fontSize: 23, fontWeight: '800' },
  chip: { paddingHorizontal: 12, paddingVertical: 11, borderRadius: 30 },
  note: { fontFamily: FONTS.body, fontSize: 15, lineHeight: 22 },
  track: { fontFamily: FONTS.bodyBold, fontSize: 16, fontWeight: '700', flexShrink: 1 },
});
