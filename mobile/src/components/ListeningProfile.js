import { FONTS } from '../constants/theme';
import React, { useEffect, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, Share, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { captureRef } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import Toast from 'react-native-toast-message';
import { useTheme } from '../context/ThemeContext';


function topCredits(items) {
  const counts = new Map();
  for (const item of items) {
    const raw = item.artist || item.artists;
    const names = (Array.isArray(raw) ? raw : [raw]).map(a => (typeof a === 'string' ? a : a?.name)?.trim());
    for (const name of new Set(names)) {
      if (name && name !== 'Unknown Artist') counts.set(name, (counts.get(name) || 0) + 1);
    }
  }
  return [...counts].sort((a, b) => b[1] - a[1]).slice(0, 4);
}

const ink = ['#ffc18d', '#ea818c', '#b99aff', '#85ddc7'];
const spotlightKey = 'groove_spotlight';
const heading = { fontFamily: FONTS.display, fontSize: 21, fontWeight: '800' };
const row = { flexDirection: 'row', alignItems: 'center' };

function artwork(item) {
  return item.image || item.coverArt || item.images?.[0]?.url || item.tracks?.items?.[0]?.track?.image;
}

export function useSpotlight(artists, albums) {
  const [pins, setPins] = useState([]);
  useEffect(() => {
    AsyncStorage.getItem(spotlightKey).then(raw => {
      const ids = JSON.parse(raw);
      if (Array.isArray(ids)) setPins(ids);
    }).catch(() => Toast.show({ type: 'error', text1: 'Couldn’t load favorites' }));
  }, []);
  const items = [...artists, ...albums];
  const featured = pins.map(id => items.find(item => item.id === id)).filter(Boolean);
  function toggle(id) {
    const next = pins.includes(id) ? pins.filter(pin => pin !== id) : [id, ...pins];
    setPins(next);
    AsyncStorage.setItem(spotlightKey, JSON.stringify(next)).catch(() =>
      Toast.show({ type: 'error', text1: 'Couldn’t save favorites on this device' }));
  }
  return { featured, pins, toggle };
}

function Wave({ seed }) {
  return <View style={{ ...row, gap: 3, height: 72 }}>
    {Array.from({ length: 48 }, (_, i) =>
      <View key={i} style={{ flex: 1, borderRadius: 8, backgroundColor: ink[i % 4],
        height: 8 + 62 * Math.abs(Math.sin(i * 13 + seed[i % seed.length])) }} />)}
  </View>;
}

export function PersonalCover({ name, items }) {
  const images = [...new Set(items.map(artwork).filter(Boolean))].slice(0, 4);
  return (
    <LinearGradient colors={['#823351', '#372149']} style={{ borderRadius: 24, overflow: 'hidden', marginBottom: -20 }}>
      <View style={{ flexDirection: 'row', height: 138 }}>
        {images.map(uri => <Image key={uri} source={{ uri }} style={{ flex: 1 }} />)}
      </View>
      <LinearGradient colors={['transparent', '#160820dd']} style={{ position: 'absolute', inset: 0, padding: 18, opacity: 0.65 }}>
        <Wave seed={Array.from(name || 'Groove', c => c.charCodeAt(0))} />
      </LinearGradient>
    </LinearGradient>
  );
}

export function CollectionTile({ tab, items, active, onPress }) {
  const { colors } = useTheme();
  const images = items.map(artwork).filter(Boolean).slice(0, 3);
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: active }} onPress={onPress}
      style={{ width: '48.5%', padding: 14, borderRadius: 20, gap: 10,
        backgroundColor: colors.surface, borderWidth: 1.5, borderColor: active ? colors.accent : 'transparent' }}>
      <View style={{ ...row, height: 44 }}>
        {images.map((uri, i) => <Image key={i} source={{ uri }} style={{ width: 44, height: 44, marginLeft: i ? -16 : 0,
          borderRadius: tab.id === 'artists' ? 22 : 10, borderWidth: 2, borderColor: colors.surface }} />)}
        {!images.length && <Ionicons name={tab.icon} size={28} color={colors.accent} />}
      </View>
      <View style={row}>
        <Text style={{ fontFamily: FONTS.bodyExtraBold, color: active ? colors.accent : colors.text, fontWeight: '800', flex: 1 }}>{tab.label}</Text>
        <Text style={{ fontFamily: FONTS.body, color: colors.textSecondary }}>{items.length}</Text>
      </View>
    </Pressable>
  );
}

function Showcase({ kind, items, spotlight }) {
  const { colors } = useTheme();
  const router = useRouter();
  const { pins, toggle, featured } = spotlight;
  const ordered = [...featured.filter(item => items.includes(item)), ...items.filter(item => !pins.includes(item.id))];
  return <View style={{ gap: 12 }}>
    <Text style={{ ...heading, color: colors.text }}>Favorite {kind}s</Text>
    {!items.length && <Text style={{ fontFamily: FONTS.body, color: colors.textSecondary }}>Save {kind}s to feature them here.</Text>}
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14 }}>
      {ordered.map(item => {
        const title = item.title || item.name;
        const uri = artwork(item);
        const selected = pins.includes(item.id);
        return <View key={item.id} style={{ width: 116 }}>
          <Pressable onPress={() => router.push('/' + kind + '/' + encodeURIComponent(item.id))}>
            <View style={{ width: 116, height: 116, backgroundColor: colors.surface, borderRadius: kind === 'artist' ? 58 : 16,
              overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
              {uri ? <Image source={{ uri }} style={{ width: 116, height: 116 }} /> : <Ionicons name="disc" size={36} color={colors.accent} />}
            </View>
            <Text numberOfLines={1} style={{ fontFamily: FONTS.bodyBold, color: colors.text, fontWeight: '700', marginTop: 8 }}>{title}</Text>
          </Pressable>
          <Pressable accessibilityLabel={'Feature ' + title} accessibilityState={{ selected }} accessibilityRole="button"
            onPress={() => toggle(item.id)} style={{ position: 'absolute', right: 0, padding: 10, backgroundColor: '#11091dcc', borderRadius: 24 }}>
            <Ionicons name={selected ? 'star' : 'star-outline'} size={18} color={ink[0]} />
          </Pressable>
        </View>;
      })}
    </ScrollView>
  </View>;
}

export function ListeningProfile({ name, genres, collections, spotlight }) {
  const { colors } = useTheme();
  const router = useRouter();
  const card = useRef(null);
  const [busy, setBusy] = useState(false);
  const counts = Object.values(collections).map(items => items.length);
  const total = counts.reduce((sum, count) => sum + count, 0);
  const credits = topCredits([...collections.Songs, ...collections.Albums]);
  const labels = Object.keys(collections).map((label, i) => counts[i] + ' ' + (counts[i] === 1 ? label.slice(0, -1) : label));
  const taste = genres.slice(0, 4).join(' · ') || credits.map(([artist]) => artist).slice(0, 2).join(' · ') || 'My collection';
  async function share() {
    setBusy(true);
    try {
      if (await Sharing.isAvailableAsync()) {
        const uri = await captureRef(card, { format: 'png', quality: 1 });
        await Sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png' });
      } else {
        await Share.share({ message: [name, 'Music DNA', taste, ...labels].join('\n') });
      }
    } catch {
      Toast.show({ type: 'error', text1: 'Couldn’t share your card' });
    } finally {
      setBusy(false);
    }
  }
  return <View style={{ gap: 18 }}>
    <View ref={card} collapsable={false}>
      <LinearGradient colors={['#983f4b', '#44112d', '#1b0b24']} style={{ padding: 22, gap: 16, borderRadius: 24 }}>
        <Text style={{ fontFamily: FONTS.bodyExtraBold, color: ink[0], fontWeight: '800', letterSpacing: 2 }}>GROOVEESTRELLA ✦</Text>
        <View>
          <Text style={{ fontFamily: FONTS.display, color: '#fff2df', fontSize: 36, fontWeight: '900' }}>Music DNA</Text>
          <Text style={{ fontFamily: FONTS.body, color: '#fff2df', fontSize: 17 }}>{name}</Text>
        </View>
        <Wave seed={counts} />
        <Text style={{ ...heading, color: '#fff2df' }}>{taste}</Text>
        <View style={{ ...row, borderRadius: 6, overflow: 'hidden', backgroundColor: '#ffffff22' }}>
          {counts.map((n, i) => <View key={i} style={{ height: 8, backgroundColor: ink[i], width: 100 * n / (total || 1) + '%' }} />)}
        </View>
        <View style={{ ...row, flexWrap: 'wrap', rowGap: 8 }}>
          {labels.map((label, i) => <Text key={i} style={{ fontFamily: FONTS.bodyBold, color: ink[i], width: '50%', fontWeight: '700' }}>● {label}</Text>)}
        </View>
      </LinearGradient>
    </View>
    <Pressable disabled={busy} onPress={share} style={{ ...row, gap: 8, justifyContent: 'center', backgroundColor: ink[0], padding: 13, borderRadius: 28 }}>
      <Ionicons name="share-outline" size={18} color="#260d21" />
      <Text style={{ fontFamily: FONTS.bodyExtraBold, color: '#260d21', fontWeight: '800' }}>{busy ? 'Preparing…' : 'Share Music DNA'}</Text>
    </Pressable>
    {credits.length > 0 && <View style={{ gap: 10 }}>
      <Text style={{ ...heading, color: colors.text }}>Most collected artists</Text>
      <Text style={{ fontFamily: FONTS.body, color: colors.textSecondary }}>By saved songs and albums</Text>
      {credits.map(([artist, count]) => <View key={artist} style={{ ...row, gap: 10 }}>
        <Text numberOfLines={1} style={{ fontFamily: FONTS.body, flex: 1, color: colors.text }}>{artist}</Text>
        <View style={{ flex: 1 }}>
          <View style={{ backgroundColor: colors.accent, height: 7, borderRadius: 6, width: 100 * count / credits[0][1] + '%' }} />
        </View>
        <Text style={{ fontFamily: FONTS.body, color: colors.textSecondary }}>{count}</Text>
      </View>)}
    </View>}
    <Pressable onPress={() => router.navigate('/library')}>
      <Text style={{ fontFamily: FONTS.bodyBold, color: colors.accent, fontWeight: '700' }}>Open library · {total} saved ↗</Text>
    </Pressable>
    <Text style={{ fontFamily: FONTS.body, color: colors.textSecondary }}>Star a saved artist or album to feature it on your cover.</Text>
    <Showcase kind="artist" items={collections.Artists} spotlight={spotlight} />
    <Showcase kind="album" items={collections.Albums} spotlight={spotlight} />
  </View>;
}
