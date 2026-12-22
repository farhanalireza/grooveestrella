import { FONTS } from '../constants/theme';
import React, { useState, useEffect } from 'react';
import { View, Pressable, Text } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Toast from 'react-native-toast-message';
import { useTheme } from '../context/ThemeContext';
import { moods } from '../services/songDetails';

/** @type {import('react-native').ViewStyle} */
const row = { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 };
const pill = { borderRadius: 24, paddingVertical: 12, paddingHorizontal: 14 };

export default function SongNotes({ id, song, credits, onCard }) {
  const { colors } = useTheme();
  const key = 'groove_feeling_' + id;
  const [panel, setPanel] = useState('');
  const [mood, setMood] = useState('');

  useEffect(() => {
    AsyncStorage.getItem(key).then(value => setMood(value || '')).catch(() => {});
  }, [key]);

  function choose(label) {
    const next = mood === label ? '' : label;
    setMood(next);
    AsyncStorage.setItem(key, next).catch(() =>
      Toast.show({ type: 'error', text1: 'Couldn’t save this feeling on this device' }));
  }

  return <View style={{ width: '100%', gap: 16, marginVertical: 22 }}>
    <View style={row}>
      {['Credits', 'Share card'].map(label =>
        <Pressable key={label} accessibilityRole="button" style={{ ...pill, backgroundColor: colors.surfaceElevated }}
          onPress={() => {
            if (label === 'Share card') return onCard();
            setPanel(label === panel ? '' : label);
          }}>
          <Text style={{ fontFamily: FONTS.bodyBold, color: panel === label ? colors.accent : colors.text, fontWeight: '700' }}>{label}</Text>
        </Pressable>)}
    </View>
    {panel === 'Credits' && <View style={{ gap: 12 }}>
      {[{ role: 'Artist', names: song.artist }, ...credits].map(({role, names}) =>
        <View key={role} style={{ flexDirection: 'row', gap: 12 }}>
          <Text style={{ fontFamily: FONTS.body, flex: 1, color: colors.textSecondary, textTransform: 'capitalize' }}>{role}</Text>
          <Text style={{ fontFamily: FONTS.bodyBold, flex: 1, textAlign: 'right', fontWeight: '700', color: colors.text }}>{names}</Text>
        </View>)}
      {!credits.length && <Text style={{ fontFamily: FONTS.body, color: colors.textSecondary }}>No additional production credits listed.</Text>}
    </View>}
    <Text style={{ fontFamily: FONTS.display, color: colors.text, fontSize: 20, fontWeight: '800', textAlign: 'center' }}>What does this song feel like?</Text>
    <View style={row}>
      {moods.map(([label, color]) => <Pressable key={label} accessibilityRole="button" accessibilityState={{ selected: mood === label }}
        onPress={() => choose(label)} style={{ ...pill, backgroundColor: mood === label ? color : colors.surface, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: mood === label ? '#211320' : color }} />
        <Text style={{ fontFamily: FONTS.bodyBold, fontWeight: '700', color: mood === label ? '#211320' : colors.text }}>{label}</Text>
      </Pressable>)}
    </View>
    {!!mood && <Text style={{ fontFamily: FONTS.body, textAlign: 'center', color: colors.textSecondary }}>Saved on this device · Tap again to clear</Text>}
  </View>;
}
