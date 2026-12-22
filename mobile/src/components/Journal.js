import { FONTS } from '../constants/theme';
import React, { useState } from 'react';
import { Image, Pressable, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';

/** @type {Record<string, { label: string, color: string, icon: React.ComponentProps<typeof Ionicons>["name"] }>} */
export const journalTypes = {
  artist: { label: 'Artist', icon: 'mic', color: '#a785f5' },
  album: { label: 'Album', icon: 'disc', color: '#ea9261' },
  track: { label: 'Song', icon: 'musical-note', color: '#49bca8' },
};

function kind(row) {
  const type = row.targetType || row.type;
  if (type === 'song' || (!type && row.trackTitle)) return 'track';
  return journalTypes[type] ? type : 'unknown';
}

export default function Journal({ entries }) {
  const router = useRouter();
  const { colors } = useTheme();
  const [type, setType] = useState('all');
  const [mode, setMode] = useState('All');
  const rows = entries.filter(row => (type === 'all' || kind(row) === type) &&
    (mode === 'All' || (mode === 'Ratings' ? row.rating > 0 : !!row.comment)));
  const rated = rows.filter(row => row.rating > 0);
  const average = rated.length ? (rated.reduce((total, row) => total + Number(row.rating), 0) / rated.length).toFixed(1) : null;

  return <View style={{ gap: 18 }}>
    <Text style={{ fontFamily: FONTS.display, color: colors.text, fontSize: 30, fontWeight: '800' }}>Journal</Text>
    <View style={{ flexDirection: 'row', gap: 8 }}>
      {Object.entries(journalTypes).map(([key, info]) =>
        <Pressable accessibilityRole="button" accessibilityState={{ selected: type === key }} key={key}
          onPress={() => setType(key === type ? 'all' : key)}
          style={{ flex: 1, gap: 6, padding: 12, backgroundColor: info.color + '24', borderRadius: 18,
            borderWidth: 1.5, borderColor: type === key ? info.color : 'transparent' }}>
          <Ionicons name={info.icon} size={20} color={info.color} />
          <Text style={{ fontFamily: FONTS.display, fontWeight: '800', color: colors.text, fontSize: 24 }}>{entries.filter(row => kind(row) === key).length}</Text>
          <Text style={{ fontFamily: FONTS.body, color: colors.text }}>{info.label}s</Text>
        </Pressable>)}
    </View>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
      {['All','Reviews','Ratings'].map(label =>
        <Pressable key={label} onPress={() => setMode(label)} style={{ padding: 12, borderRadius: 24, backgroundColor: colors.surface }}>
          <Text style={{ fontFamily: FONTS.bodyBold, fontWeight: '700', color: mode === label ? colors.accent : colors.textSecondary }}>{label}</Text>
        </Pressable>)}
    </ScrollView>
    <Text style={{ fontFamily: FONTS.body, color: colors.textSecondary }}>{rows.length} logged{average ? ' · ' + average + '/10 average' : ''} · On this device</Text>
    {!rows.length && <Text style={{ fontFamily: FONTS.body, color: colors.text }}>No entries here yet. Rate or review an artist, album or song to add it.</Text>}
    {rows.map((row, index) => {
      const key = kind(row);
      const info = journalTypes[key];
      const date = new Date(row.createdAt);
      const prev = new Date(rows[index - 1]?.createdAt);
      const month = date.toLocaleDateString('en', { month: 'long', year: 'numeric' });
      return <View key={row.id || index} style={{ gap: 12 }}>
        {Number.isFinite(+date) && (date.getMonth() !== prev.getMonth() || date.getFullYear() !== prev.getFullYear()) &&
          <Text style={{ fontFamily: FONTS.display, fontSize: 20, fontWeight: '800', color: colors.text }}>{month}</Text>}
        <Pressable disabled={!info || !row.targetId} onPress={() => router.push('/' + key + '/' + encodeURIComponent(row.targetId))}
          style={{ flexDirection: 'row', gap: 12, paddingBottom: 16, borderBottomWidth: 1, borderColor: colors.border }}>
          {row.image ? <Image source={{ uri: row.image }} style={{ width: 62, height: 62, borderRadius: key === 'artist' ? 31 : 12 }} /> : null}
          <View style={{ flex: 1, gap: 6 }}>
            <Text style={{ fontFamily: FONTS.body, color: colors.textSecondary }}>{info?.label || 'Unassigned'} · {row.comment ? 'Review' : 'Rating'}{row.rating ? ' · ' + row.rating + '/10' : ''}</Text>
            <Text style={{ fontFamily: FONTS.bodyBold, color: colors.text, fontWeight: '700', fontSize: 17 }}>{row.title || row.trackTitle || 'Saved note'}</Text>
            {!!row.comment && <Text style={{ fontFamily: FONTS.body, color: colors.text, lineHeight: 22 }}>{row.comment}</Text>}
            {Number.isFinite(+date) && <Text style={{ fontFamily: FONTS.body, color: colors.textSecondary }}>{date.toLocaleDateString()}</Text>}
          </View>
        </Pressable>
      </View>;
    })}
  </View>;
}
