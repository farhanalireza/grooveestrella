import React, { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { FONTS } from '../../../src/constants/theme';
import { useTheme } from '../../../src/context/ThemeContext';
import { fetchArtist, fetchAlbumPage } from '../../../src/services/api';
import { loadListenOrder } from '../../../src/services/listenOrder';

export default function ListenOrderScreen() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const { colors } = useTheme();
  const [order, setOrder] = useState(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    fetchArtist(String(id))
      .then(artist => loadListenOrder(artist, offset => fetchAlbumPage(artist.id, offset), artist.listenOrderIds))
      .then(data => { if (active) setOrder(data); })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [id, attempt]);

  const muted = { color: colors.textSecondary, fontFamily: FONTS.body };
  const count = order?.releases.length || 0;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <FlatList
        contentContainerStyle={{ padding: 20, paddingBottom: 60 }}
        data={order?.releases || []}
        keyExtractor={item => item.id}
        ListHeaderComponent={
          <View style={{ gap: 10, marginBottom: 18 }}>
            <Pressable accessibilityRole="link" hitSlop={10} style={styles.back}
              onPress={() => router.canGoBack() ? router.back() : router.replace(`/artist/${id}`)}>
              <Ionicons name="arrow-back" size={18} color={colors.textSecondary} />
              <Text style={[muted, { flexShrink: 1 }]}>{order?.artistName || 'Back to artist'}</Text>
            </Pressable>
            <Text accessibilityRole="header" style={{ fontFamily: FONTS.display, fontSize: 36, color: colors.text }}>Listen Order</Text>
            {!order && !failed && <ActivityIndicator accessibilityLabel="Loading studio albums" color={colors.accent} />}
            {(failed || order?.incomplete) && (
              <Pressable accessibilityRole="button" onPress={() => {
                setOrder(null);
                setFailed(false);
                setAttempt(n => n + 1);
              }}>
                <Text style={muted}>{failed ? 'Couldn’t load studio albums.' : 'Some studio albums couldn’t be loaded.'} Try again</Text>
              </Pressable>
            )}
            {order && <Text style={muted}>{count
              ? `${order.curated ? 'Curated order' : 'Oldest first'} · ${count} ${count === 1 ? 'studio album' : 'studio albums'}`
              : 'No studio albums listed yet.'}</Text>}
          </View>
        }
        renderItem={({ item, index }) => (
          <Pressable accessibilityRole="link" style={styles.row} onPress={() => router.push(`/album/${item.id}`)}>
            <View style={[styles.line, { backgroundColor: colors.border, top: index === 0 ? '50%' : 0, bottom: index === count - 1 ? '50%' : 0 }]} />
            <View style={[styles.number, { borderColor: colors.border, backgroundColor: colors.bg }]}>
              <Text style={{ color: colors.accent, fontFamily: FONTS.bodySemiBold, fontSize: 12 }}>{index + 1}</Text>
            </View>
            <View style={[styles.artwork, { backgroundColor: colors.surface }]}>
              <Ionicons name="disc-outline" size={24} color={colors.textSecondary} />
              <Image source={{ uri: item.artwork }} style={StyleSheet.absoluteFill} />
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={{ fontFamily: FONTS.displaySemiBold, color: colors.text, fontSize: 18 }}>{item.title}</Text>
              <Text style={muted}>{item.year || 'Year unknown'} · {item.type}</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={colors.textSecondary} />
          </Pressable>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  back: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  line: { position: 'absolute', width: 1, left: 16 },
  number: { width: 32, height: 32, borderRadius: 16, borderWidth: 1, justifyContent: 'center', alignItems: 'center' },
  artwork: { width: 56, height: 56, overflow: 'hidden', borderRadius: 8, justifyContent: 'center', alignItems: 'center' },
});
